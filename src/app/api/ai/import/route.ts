import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_NOT_CONFIGURED_MSG, aiConfigured, aiJson, sanitizeDraft } from "@/lib/ai";
import { authOptions } from "@/lib/auth";
import { checkAiLimit, RATE_LIMIT_MSG } from "@/lib/ratelimit";

export const runtime = "nodejs";
export const maxDuration = 60;

const BodySchema = z.object({ url: z.string().url().max(2000) });

const SOCIAL_HOSTS =
  /(^|\.)(instagram\.com|tiktok\.com|youtube\.com|youtu\.be|facebook\.com|fb\.watch)$/i;

function isSocialUrl(raw: string): boolean {
  try {
    return SOCIAL_HOSTS.test(new URL(raw).hostname);
  } catch {
    return false;
  }
}

function decodeEntities(s: string): string {
  return s
    .replace(/&quot;/g, '"')
    .replace(/&#x27;|&#39;/g, "'")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&#(\d+);/g, (_, n) => String.fromCharCode(Number(n)));
}

function ogTag(html: string, prop: string): string | null {
  const re = new RegExp(
    `<meta[^>]+(?:property|name)=["']${prop}["'][^>]+content=["']([^"']*)["']|<meta[^>]+content=["']([^"']*)["'][^>]+(?:property|name)=["']${prop}["']`,
    "i"
  );
  const m = html.match(re);
  const val = m?.[1] ?? m?.[2];
  return val ? decodeEntities(val) : null;
}

async function fetchPage(url: string): Promise<string> {
  const res = await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1",
      Accept: "text/html,application/xhtml+xml",
      "Accept-Language": "en-US,en;q=0.9",
    },
    redirect: "follow",
    signal: AbortSignal.timeout(15000),
  });
  if (!res.ok) throw new Error(`fetch ${res.status}`);
  return res.text();
}

async function imageToDataUrl(url: string): Promise<string | null> {
  try {
    const res = await fetch(url, {
      signal: AbortSignal.timeout(12000),
      headers: { "User-Agent": "Mozilla/5.0" },
    });
    if (!res.ok) return null;
    const type = res.headers.get("content-type") ?? "image/jpeg";
    if (!type.startsWith("image/")) return null;
    const buf = Buffer.from(await res.arrayBuffer());
    if (buf.byteLength > 4_000_000) return null;
    return `data:${type};base64,${buf.toString("base64")}`;
  } catch {
    return null;
  }
}

/** Crude but effective HTML → text, preferring schema.org Recipe JSON-LD when present. */
function htmlToRecipeText(html: string): string {
  const ldBlocks: string[] = [];
  const ldRegex = /<script[^>]*type=["']application\/ld\+json["'][^>]*>([\s\S]*?)<\/script>/gi;
  let m: RegExpExecArray | null;
  while ((m = ldRegex.exec(html)) !== null) {
    if (/recipe/i.test(m[1])) ldBlocks.push(m[1].slice(0, 12000));
  }

  const text = html
    .replace(/<script[\s\S]*?<\/script>/gi, " ")
    .replace(/<style[\s\S]*?<\/style>/gi, " ")
    .replace(/<!--[\s\S]*?-->/g, " ")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|li|h[1-6]|div|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&#?\w+;/g, " ")
    .replace(/[ \t]+/g, " ")
    .replace(/\n\s*\n+/g, "\n")
    .trim();

  const parts = [];
  if (ldBlocks.length) parts.push("STRUCTURED DATA (schema.org):\n" + ldBlocks.join("\n"));
  parts.push("PAGE TEXT:\n" + text);
  return parts.join("\n\n").slice(0, 18000);
}

const WEB_SYSTEM = `You extract recipes from web page content into clean JSON for a cookbook app.
Rules:
- Extract the SINGLE main recipe on the page faithfully — do not invent ingredients or steps that aren't there.
- Convert quantities to metric where the page gives convertible amounts ("1 cup flour" → 125 g flour); keep tsp/tbsp for small amounts; use "piece"/"clove" for count items.
- Allowed units ONLY: g, kg, ml, l, tsp, tbsp, cup, oz, lb, piece, clove, slice, can, bunch, sprig, pinch.
- Ingredient names plain and generic, preparation details go in "note" ("finely chopped").
- If the page clearly contains no recipe, respond {"error": "no recipe found"}.
Respond with JSON only.`;

const SOCIAL_SYSTEM = `You reconstruct recipes from social-media food posts (Instagram reels, TikToks, YouTube shorts) using the post caption and the cover image.
Rules:
- If the caption contains the recipe, extract it FAITHFULLY (quantities, steps, order).
- If the caption is thin, reconstruct the most plausible complete recipe for the dish shown, using the cover image and title; keep it realistic and cookable. Set "reconstructed": true in that case and quantities become your best professional estimate.
- Quantities metric-first (g/ml); allowed units ONLY: g, kg, ml, l, tsp, tbsp, cup, oz, lb, piece, clove, slice, can, bunch, sprig, pinch.
- Ingredient names plain and generic; prep details in "note".
- Steps must be complete enough to cook from, with temperatures (°C) and timing cues.
- If the post is clearly not food, respond {"error": "no recipe found"}.
Respond with JSON only.`;

const JSON_SHAPE = `{"title": string, "description": string, "cuisine": string, "servings": number, "prepMin": number, "cookMin": number, "tags": string[], "ingredients": [{"quantity": number, "unit": string, "name": string, "note": string}], "steps": string[], "reconstructed": boolean}`;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  const rate = checkAiLimit((session.user as any).id ?? session.user.email ?? "anon", "import");
  if (!rate.ok) {
    return NextResponse.json({ error: RATE_LIMIT_MSG }, { status: 429, headers: { "Retry-After": String(rate.retryAfterSec) } });
  }
  if (!aiConfigured()) return NextResponse.json({ error: AI_NOT_CONFIGURED_MSG }, { status: 503 });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That doesn't look like a URL." }, { status: 400 });
  const url = parsed.data.url;

  let html: string;
  try {
    html = await fetchPage(url);
  } catch {
    return NextResponse.json(
      { error: "Couldn't reach that page — check the link, or try the screenshot import instead." },
      { status: 502 }
    );
  }

  try {
    if (isSocialUrl(url)) {
      const caption = ogTag(html, "og:description") ?? ogTag(html, "description") ?? "";
      const title = ogTag(html, "og:title") ?? "";
      const imageUrl = ogTag(html, "og:image");
      const imageDataUrl = imageUrl ? await imageToDataUrl(imageUrl) : null;

      if (!caption && !imageDataUrl) {
        return NextResponse.json(
          {
            error:
              "That post is private or hides its caption from the web. Easiest fix: screenshot the recipe (or the video) and use “Import from screenshot”.",
          },
          { status: 422 }
        );
      }

      const user = `Reconstruct the recipe from this social media post.

POST TITLE: ${title || "(none)"}
POST CAPTION:
${caption || "(no caption — rely on the image)"}

JSON schema: ${JSON_SHAPE}`;

      const raw = await aiJson<any>({
        system: SOCIAL_SYSTEM,
        user,
        imageDataUrl: imageDataUrl ?? undefined,
        temperature: 0.4,
      });
      if (raw?.error) {
        return NextResponse.json({ error: "That post doesn't look like a recipe." }, { status: 422 });
      }
      const draft = sanitizeDraft(raw);
      if (!draft) return NextResponse.json({ error: "Couldn't build a usable recipe from that post." }, { status: 422 });
      if (raw?.reconstructed) {
        draft.description = [draft.description, "AI-reconstructed from the video — check quantities before trusting the nutrition."]
          .filter(Boolean)
          .join(" ");
      }
      return NextResponse.json({ draft, source: "social" });
    }

    // Regular recipe website
    const user = `Extract the recipe from this page content.

JSON schema: ${JSON_SHAPE}

${htmlToRecipeText(html)}`;
    const raw = await aiJson<any>({ system: WEB_SYSTEM, user, temperature: 0.2 });
    if (raw?.error) {
      return NextResponse.json({ error: "No recipe found on that page." }, { status: 422 });
    }
    const draft = sanitizeDraft(raw);
    if (!draft) return NextResponse.json({ error: "Couldn't extract a usable recipe from that page." }, { status: 422 });
    return NextResponse.json({ draft, source: "web" });
  } catch (e) {
    console.error("AI import failed:", e);
    return NextResponse.json({ error: "Extraction failed — try again in a moment." }, { status: 502 });
  }
}

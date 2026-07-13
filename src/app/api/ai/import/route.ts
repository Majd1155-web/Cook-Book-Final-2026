import { getServerSession } from "next-auth";
import { NextResponse } from "next/server";
import { z } from "zod";
import { AI_NOT_CONFIGURED_MSG, aiConfigured, aiJson, sanitizeDraft } from "@/lib/ai";
import { authOptions } from "@/lib/auth";

export const runtime = "nodejs";
export const maxDuration = 60;

const BodySchema = z.object({ url: z.string().url().max(2000) });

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

const SYSTEM = `You extract recipes from web page content into clean JSON for a cookbook app.
Rules:
- Extract the SINGLE main recipe on the page faithfully — do not invent ingredients or steps that aren't there.
- Convert quantities to metric where the page gives convertible amounts ("1 cup flour" → 125 g flour); keep tsp/tbsp for small amounts; use "piece"/"clove" for count items.
- Allowed units ONLY: g, kg, ml, l, tsp, tbsp, cup, oz, lb, piece, clove, slice, can, bunch, sprig, pinch.
- Ingredient names plain and generic, preparation details go in "note" ("finely chopped").
- If the page clearly contains no recipe, respond {"error": "no recipe found"}.
Respond with JSON only.`;

export async function POST(req: Request) {
  const session = await getServerSession(authOptions);
  if (!session?.user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });
  if (!aiConfigured()) return NextResponse.json({ error: AI_NOT_CONFIGURED_MSG }, { status: 503 });

  const parsed = BodySchema.safeParse(await req.json().catch(() => null));
  if (!parsed.success) return NextResponse.json({ error: "That doesn't look like a URL." }, { status: 400 });

  let html: string;
  try {
    const res = await fetch(parsed.data.url, {
      headers: {
        "User-Agent":
          "Mozilla/5.0 (compatible; SaltAndEmber/1.0; personal cookbook recipe importer)",
        Accept: "text/html,application/xhtml+xml",
      },
      redirect: "follow",
      signal: AbortSignal.timeout(15000),
    });
    if (!res.ok) throw new Error(`fetch ${res.status}`);
    html = await res.text();
  } catch {
    return NextResponse.json(
      { error: "Couldn't reach that page — check the link or paste the recipe text into the editor instead." },
      { status: 502 }
    );
  }

  const user = `Extract the recipe from this page content.

JSON schema:
{"title": string, "description": string, "cuisine": string, "servings": number, "prepMin": number, "cookMin": number, "tags": string[], "ingredients": [{"quantity": number, "unit": string, "name": string, "note": string}], "steps": string[]}

${htmlToRecipeText(html)}`;

  try {
    const raw = await aiJson<any>({ system: SYSTEM, user, temperature: 0.2 });
    if (raw?.error) {
      return NextResponse.json({ error: "No recipe found on that page." }, { status: 422 });
    }
    const draft = sanitizeDraft(raw);
    if (!draft) return NextResponse.json({ error: "Couldn't extract a usable recipe from that page." }, { status: 422 });
    return NextResponse.json({ draft });
  } catch (e) {
    console.error("AI import failed:", e);
    return NextResponse.json({ error: "Extraction failed — try again in a moment." }, { status: 502 });
  }
}

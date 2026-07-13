import IdeasWizard from "@/components/IdeasWizard";
import { aiConfigured } from "@/lib/ai";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Ideas" };

export default async function IdeasPage() {
  const user = await requireUser();
  const pantry = await prisma.pantryItem.findMany({
    where: { householdId: user.householdId },
    include: { ingredient: { select: { name: true } } },
    orderBy: { ingredient: { name: "asc" } },
  });

  return (
    <div className="space-y-8 pt-4 md:pt-8">
      <div className="mx-auto max-w-2xl">
        <p className="eyebrow">The house chef</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          What should we cook?
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          Answer a few quick questions and get three brand-new dishes invented for tonight — not
          just picks from the book.
        </p>
        {!aiConfigured() && (
          <p className="mt-4 rounded-xl bg-terracotta-wash px-4 py-3 text-sm text-terracotta-deep">
            AI isn't configured yet. Grab a <strong>free</strong> Gemini API key at{" "}
            <span className="font-mono text-xs">aistudio.google.com/apikey</span> and add it as{" "}
            <span className="font-mono text-xs">GEMINI_API_KEY</span> — details in the README.
          </p>
        )}
      </div>

      <div data-tour="ideas-wizard">
        <IdeasWizard pantry={pantry.map((p) => p.ingredient.name)} />
      </div>
    </div>
  );
}

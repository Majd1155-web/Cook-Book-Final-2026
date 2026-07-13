import HouseholdSettings from "@/components/HouseholdSettings";
import TourLauncher from "@/components/TourLauncher";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";
import { timeAgo } from "@/lib/format";

export const dynamic = "force-dynamic";
export const metadata = { title: "Household" };

export default async function HouseholdPage() {
  const user = await requireUser();
  const household = await prisma.household.findUniqueOrThrow({
    where: { id: user.householdId },
    include: {
      users: { orderBy: { createdAt: "asc" }, select: { id: true, name: true, email: true, role: true, createdAt: true } },
      _count: { select: { recipes: true } },
    },
  });

  return (
    <div className="mx-auto max-w-2xl space-y-8 pt-4 md:pt-8">
      <div>
        <p className="eyebrow">Who shares this kitchen</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Household
        </h1>
        <p className="mt-3 text-sm text-ink-soft">
          {household._count.recipes} shared recipe{household._count.recipes === 1 ? "" : "s"} ·
          everything here is visible to every member, and only to them.
        </p>
      </div>

      <HouseholdSettings
        name={household.name}
        inviteCode={household.inviteCode}
        isOwner={user.role === "OWNER"}
      />

      <TourLauncher label="Replay the app tour" />

      <section>
        <h2 className="mb-3 font-display text-2xl font-semibold tracking-tight">
          Members <span className="text-sm font-normal text-ink-faint">{household.users.length}</span>
        </h2>
        <ul className="card divide-y divide-line-soft">
          {household.users.map((m) => (
            <li key={m.id} className="flex items-center gap-4 px-5 py-4">
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-olive font-semibold text-cream">
                {m.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate font-semibold">
                  {m.name}
                  {m.id === user.id && <span className="ml-1.5 text-xs font-normal text-ink-faint">(you)</span>}
                </p>
                <p className="truncate text-xs text-ink-faint">{m.email}</p>
              </div>
              <div className="text-right">
                <p className={`text-xs font-semibold uppercase tracking-wider ${m.role === "OWNER" ? "text-terracotta" : "text-ink-soft"}`}>
                  {m.role.toLowerCase()}
                </p>
                <p className="text-[11px] text-ink-faint">joined {timeAgo(m.createdAt)}</p>
              </div>
            </li>
          ))}
        </ul>
      </section>

      <p className="text-xs leading-relaxed text-ink-faint">
        Sessions expire after {process.env.SESSION_MAX_AGE_HOURS || 10} hours — you'll be asked to
        sign in again. Health profiles and coach chats stay private to each member; everything else
        in the kitchen is shared.
      </p>
    </div>
  );
}

import AutoRefresh from "@/components/AutoRefresh";
import ShoppingList from "@/components/ShoppingList";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shopping list" };

export default async function ShoppingPage() {
  const user = await requireUser();
  const items = await prisma.shoppingListItem.findMany({
    where: { householdId: user.householdId },
    orderBy: [{ checked: "asc" }, { createdAt: "asc" }],
  });

  return (
    <div className="space-y-8 pt-4 md:pt-8">
      <AutoRefresh intervalMs={20000} />
      <div className="mx-auto max-w-xl">
        <p className="eyebrow">Shared with your kitchen</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Shopping list
        </h1>
      </div>
      <div data-tour="shopping-list">
      <ShoppingList
        items={items.map((i) => ({
          id: i.id,
          name: i.name,
          quantity: i.quantity,
          unit: i.unit,
          checked: i.checked,
        }))}
      />
      </div>
    </div>
  );
}

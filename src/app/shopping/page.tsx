import AutoRefresh from "@/components/AutoRefresh";
import ShoppingList from "@/components/ShoppingList";
import { requireUser } from "@/lib/auth";
import { prisma } from "@/lib/db";

export const dynamic = "force-dynamic";
export const metadata = { title: "Shopping list" };

export default async function ShoppingPage() {
  await requireUser();
  const items = await prisma.shoppingListItem.findMany({
    orderBy: [{ checked: "asc" }, { createdAt: "asc" }],
  });

  return (
    <div className="space-y-8 pt-4 md:pt-8">
      <AutoRefresh intervalMs={20000} />
      <div className="mx-auto max-w-xl">
        <p className="eyebrow">Shared between you two</p>
        <h1 className="mt-2 font-display text-4xl font-semibold tracking-tight md:text-5xl">
          Shopping list
        </h1>
      </div>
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
  );
}

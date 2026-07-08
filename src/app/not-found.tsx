import Link from "next/link";

export default function NotFound() {
  return (
    <div className="flex min-h-[70vh] flex-col items-center justify-center gap-5 text-center">
      <p className="eyebrow">Page not found</p>
      <h1 className="font-display text-6xl font-semibold italic tracking-tight text-terracotta">
        Burnt.
      </h1>
      <p className="max-w-sm text-sm text-ink-soft">
        Whatever was here has been taken off the heat. Head back to the book.
      </p>
      <Link href="/" className="btn-primary mt-2">
        Back to the kitchen
      </Link>
    </div>
  );
}

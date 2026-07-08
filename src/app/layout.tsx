import type { Metadata } from "next";
import { Fraunces, Work_Sans } from "next/font/google";
import { getServerSession } from "next-auth";
import { authOptions } from "@/lib/auth";
import { APP_NAME, APP_TAGLINE } from "@/lib/config";
import SiteNav from "@/components/SiteNav";
import "./globals.css";

const fraunces = Fraunces({
  subsets: ["latin"],
  variable: "--font-display",
  style: ["normal", "italic"],
});
const workSans = Work_Sans({ subsets: ["latin"], variable: "--font-body" });

export const metadata: Metadata = {
  title: { default: APP_NAME, template: `%s · ${APP_NAME}` },
  description: APP_TAGLINE,
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const session = await getServerSession(authOptions);
  return (
    <html lang="en" className={`${fraunces.variable} ${workSans.variable}`}>
      <body>
        {session?.user && <SiteNav userName={session.user.name ?? "Cook"} />}
        <main className="mx-auto w-full max-w-page px-4 pb-28 pt-4 sm:px-8 md:pb-16">
          {children}
        </main>
      </body>
    </html>
  );
}

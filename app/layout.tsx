import type { Metadata } from "next";
import { Figtree } from "next/font/google";
import { cookies } from "next/headers";
import "./globals.css";

const figtree = Figtree({ subsets: ["latin"], variable: "--font-figtree" });
export const metadata: Metadata = { title: { default: "Folio", template: "%s · Folio" }, description: "Write, import and share documents." };

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  // Read on the server so the chosen theme never flashes. No cookie means follow the system.
  const theme = (await cookies()).get("theme")?.value;
  return (
    <html lang="en" className={figtree.variable} data-theme={theme === "light" || theme === "dark" ? theme : undefined} suppressHydrationWarning>
      <body>{children}</body>
    </html>
  );
}

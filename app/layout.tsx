import type { Metadata } from "next";
import { Geist, Geist_Mono } from "next/font/google";
import "./globals.css";
import { Sidebar } from "@/components/Sidebar";
import { SmartEmbedDock } from "@/components/SmartEmbedDock";
import { BRAND } from "@/lib/brand";

const geistSans = Geist({ variable: "--font-geist-sans", subsets: ["latin"] });
const geistMono = Geist_Mono({ variable: "--font-geist-mono", subsets: ["latin"] });

export const metadata: Metadata = {
  title: { default: BRAND.product, template: `%s · ${BRAND.product}` },
  description: `${BRAND.product} — ${BRAND.demoNotice}. Zoom Contact Center integration demo.`,
  // Demo environment with fictional data: keep it out of search engines.
  robots: { index: false, follow: false },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${geistSans.variable} ${geistMono.variable} h-full antialiased`}>
      <body className="min-h-screen">
        <div className="grid h-screen grid-cols-[232px_minmax(0,1fr)_380px]">
          <Sidebar />
          <main className="overflow-y-auto">{children}</main>
          <SmartEmbedDock />
        </div>
      </body>
    </html>
  );
}

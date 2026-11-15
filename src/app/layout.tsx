import type { Metadata, Viewport } from "next";
import { Inter } from "next/font/google";
import { ThemeProvider } from "next-themes";
import "./globals.css";
import Sidebar from "@/components/Sidebar";
import BottomNav from "@/components/BottomNav";
import Topbar from "@/components/Topbar";
import { accentBootScript } from "@/components/accent";
import { getMe } from "@/lib/me";
import { DialogProvider } from "@/components/Dialog";
import { DevTagProvider } from "@/components/DevTag";
import AutoRefresh from "@/components/AutoRefresh";
import NavProgress from "@/components/NavProgress";
import { getCatalog } from "@/lib/db";
import { DEFAULT_DEV_TAG, DEV_TAG_ID } from "@/lib/devtag";
import { can } from "@/lib/perms";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  title: { default: "ReinNime", template: "%s · ReinNime" },
  description: "Streaming anime subtitle Indonesia gratis.",
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f7fb" },
    { media: "(prefers-color-scheme: dark)", color: "#0d0e12" },
  ],
};

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const [me, catalog] = await Promise.all([getMe(), getCatalog().catch(() => null)]);
  return (
    <html lang="id" suppressHydrationWarning className={inter.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: accentBootScript }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
         <DialogProvider>
         <DevTagProvider tag={catalog?.tags[DEV_TAG_ID] || DEFAULT_DEV_TAG}>
          <Sidebar showDashboard={!!me && !me.blocked && can(me.role, "dashboard")} />
          <div className="md:pl-60">
            <Topbar />
            <main className="mx-auto max-w-7xl px-4 pb-24 pt-4 md:px-6 md:pb-10">{children}</main>
          </div>
          <BottomNav />
          <AutoRefresh />
          <NavProgress />
         </DevTagProvider>
         </DialogProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

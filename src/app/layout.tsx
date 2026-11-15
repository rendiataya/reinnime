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
  const me = await getMe();
  return (
    <html lang="id" suppressHydrationWarning className={inter.variable}>
      <head>
        <script dangerouslySetInnerHTML={{ __html: accentBootScript }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider attribute="class" defaultTheme="system" enableSystem disableTransitionOnChange>
         <DialogProvider>
          <Sidebar showDashboard={!!me && !me.blocked && can(me.role, "dashboard")} />
          <div className="md:pl-60">
            <Topbar />
            <main className="mx-auto max-w-7xl px-4 pb-24 pt-4 md:px-6 md:pb-10">{children}</main>
          </div>
          <BottomNav />
         </DialogProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

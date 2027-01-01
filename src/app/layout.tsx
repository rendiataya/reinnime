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
import ChangelogModal from "@/components/Changelog";
import { getCatalog } from "@/lib/db";
import { DEFAULT_DEV_TAG, DEV_TAG_ID } from "@/lib/devtag";
import { can } from "@/lib/perms";
import { SITE_DESCRIPTION, SITE_KEYWORDS, SITE_NAME, SITE_TAGLINE, SITE_URL } from "@/lib/site";

const inter = Inter({ subsets: ["latin"], variable: "--font-inter" });

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: { default: `${SITE_NAME} — ${SITE_TAGLINE}`, template: `%s · ${SITE_NAME}` },
  description: SITE_DESCRIPTION,
  keywords: SITE_KEYWORDS,
  applicationName: SITE_NAME,
  openGraph: {
    type: "website",
    siteName: SITE_NAME,
    locale: "id_ID",
    url: "/",
    title: `${SITE_NAME} — ${SITE_TAGLINE}`,
    description: SITE_DESCRIPTION,
  },
  twitter: { card: "summary_large_image", title: `${SITE_NAME} — ${SITE_TAGLINE}`, description: SITE_DESCRIPTION },
  robots: { index: true, follow: true, googleBot: { index: true, follow: true, "max-image-preview": "large" } },
  // Google Search Console "HTML tag" verification — set GOOGLE_SITE_VERIFICATION in Vercel
  verification: process.env.GOOGLE_SITE_VERIFICATION ? { google: process.env.GOOGLE_SITE_VERIFICATION } : undefined,
};
export const viewport: Viewport = {
  width: "device-width",
  initialScale: 1,
  themeColor: [
    { media: "(prefers-color-scheme: light)", color: "#f6f6f7" },
    { media: "(prefers-color-scheme: dark)", color: "#0a0a0b" },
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
        <ThemeProvider attribute="class" defaultTheme="dark" enableSystem disableTransitionOnChange>
         <DialogProvider>
         <DevTagProvider tag={catalog?.tags[DEV_TAG_ID] || DEFAULT_DEV_TAG}>
          <Sidebar showDashboard={!!me && !me.blocked && can(me.role, "dashboard")} />
          <div className="md:pl-16">
            <Topbar />
            <main className="mx-auto max-w-[1400px] px-4 pb-24 pt-4 md:px-7 md:pb-12">{children}</main>
          </div>
          <BottomNav />
          <AutoRefresh />
          <NavProgress />
          <ChangelogModal />
         </DevTagProvider>
         </DialogProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}

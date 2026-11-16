import { Home, Search, LayoutGrid, Bookmark, User, Package, ListVideo, Settings, Star, History, CalendarDays } from "lucide-react";

export const NAV = [
  { href: "/", label: "Home", icon: Home, mobile: true },
  { href: "/search", label: "Cari", icon: Search, mobile: true },
  { href: "/history", label: "Riwayat", icon: History, mobile: true },
  { href: "/jadwal", label: "Jadwal", icon: CalendarDays, mobile: false },
  { href: "/genre", label: "Genre", icon: LayoutGrid, mobile: false },
  { href: "/anime", label: "Daftar Anime", icon: ListVideo, mobile: false },
  { href: "/batch", label: "Batch", icon: Package, mobile: false },
  { href: "/watchlist", label: "Watchlist", icon: Bookmark, mobile: true },
  { href: "/favorites", label: "Favorit", icon: Star, mobile: false },
  { href: "/profile", label: "Profil", icon: User, mobile: true },
  { href: "/settings", label: "Pengaturan", icon: Settings, mobile: false },
];

export const isActive = (path: string, href: string) =>
  href === "/" ? path === "/" : path === href || path.startsWith(href + "/");

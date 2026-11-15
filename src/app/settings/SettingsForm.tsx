"use client";
import { useTheme } from "next-themes";
import { Check, Monitor, Moon, Sun } from "lucide-react";
import { useEffect, useState } from "react";
import { ACCENTS, ACCENT_KEY, applyAccent } from "@/components/accent";

const MODES = [
  { id: "light", label: "Terang", icon: Sun },
  { id: "dark", label: "Gelap", icon: Moon },
  { id: "system", label: "Sistem", icon: Monitor },
];

export default function SettingsForm() {
  const { theme, setTheme, resolvedTheme } = useTheme();
  const [mounted, setMounted] = useState(false);
  const [accent, setAccent] = useState("red");
  useEffect(() => {
    setMounted(true);
    try { setAccent(localStorage.getItem(ACCENT_KEY) || "red"); } catch {}
  }, []);

  const card = "surface bordered rounded-2xl border p-4 md:p-5";
  const bg = mounted && resolvedTheme === "dark" ? "#0d0e12" : "#ffffff";
  const fg = mounted && resolvedTheme === "dark" ? "#ffffff" : "#14161c";

  return (
    <div className="space-y-4">
      <section className={card}>
        <h2 className="font-bold">Mode tampilan</h2>
        <div className="mt-3 grid grid-cols-3 gap-2">
          {MODES.map(({ id, label, icon: Icon }) => {
            const on = mounted && theme === id;
            return (
              <button
                key={id}
                onClick={() => setTheme(id)}
                className={`flex flex-col items-center gap-1.5 rounded-xl border-2 p-3 text-sm font-medium transition ${
                  on ? "border-brand-500 text-brand-500" : "bordered surface-2"
                }`}
              >
                <Icon size={20} /> {label}
              </button>
            );
          })}
        </div>
      </section>

      <section className={card}>
        <h2 className="font-bold">Warna tema</h2>
        <p className="muted mt-0.5 text-sm">Dipadukan dengan mode gelap/terang yang kamu pilih.</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-3">
          {ACCENTS.map((a) => {
            const on = accent === a.id;
            return (
              <button
                key={a.id}
                onClick={() => { applyAccent(a.id); setAccent(a.id); }}
                className={`relative overflow-hidden rounded-xl border-2 text-left transition ${on ? "" : "bordered"}`}
                style={on ? { borderColor: a.color } : undefined}
              >
                <div className="flex h-14 items-center gap-2 px-3" style={{ background: bg }}>
                  <span className="h-6 w-6 rounded-full" style={{ background: a.color }} />
                  <span className="h-2 flex-1 rounded-full opacity-30" style={{ background: fg }} />
                </div>
                <div className="surface-2 flex items-center justify-between px-3 py-2 text-sm font-medium">
                  {a.name} {mounted ? (resolvedTheme === "dark" ? "Hitam" : "Putih") : ""}
                  {on && <Check size={16} style={{ color: a.color }} />}
                </div>
              </button>
            );
          })}
        </div>
      </section>
    </div>
  );
}

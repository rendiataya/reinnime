"use client";
import { AlertTriangle, CheckCircle2, Info, Trash2 } from "lucide-react";
import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";

type Tone = "danger" | "info" | "success";
type Opts = { title: string; message?: string; confirmText?: string; cancelText?: string; tone?: Tone };
type State = Opts & { kind: "confirm" | "alert"; resolve: (v: boolean) => void };

const Ctx = createContext<{ confirm: (o: Opts) => Promise<boolean>; alert: (o: Opts) => Promise<void> } | null>(null);

/** Popup-card replacement for window.confirm / window.alert. */
export function useDialog() {
  const c = useContext(Ctx);
  if (!c) throw new Error("useDialog must be used inside <DialogProvider>");
  return c;
}

const ICON = { danger: Trash2, info: Info, success: CheckCircle2 } as const;
const ICON_BG = { danger: "bg-red-500/15 text-red-500", info: "bg-brand-500/15 text-brand-500", success: "bg-emerald-500/15 text-emerald-500" };

export function DialogProvider({ children }: { children: React.ReactNode }) {
  const [d, setD] = useState<State | null>(null);
  const okRef = useRef<HTMLButtonElement>(null);

  const confirm = useCallback((o: Opts) => new Promise<boolean>((resolve) => setD({ ...o, kind: "confirm", resolve })), []);
  const alert = useCallback(
    (o: Opts) => new Promise<void>((resolve) => setD({ ...o, kind: "alert", resolve: () => resolve() })),
    [],
  );
  const close = (v: boolean) => { d?.resolve(v); setD(null); };

  useEffect(() => {
    if (!d) return;
    okRef.current?.focus();
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") close(false); };
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [d]);

  const tone = d?.tone || (d?.kind === "alert" ? "info" : "danger");
  const Icon = d?.kind === "alert" && tone === "info" ? AlertTriangle : ICON[tone];

  return (
    <Ctx.Provider value={{ confirm, alert }}>
      {children}
      {d && (
        <div className="fixed inset-0 z-[100] grid place-items-center p-4" role="dialog" aria-modal="true" aria-labelledby="dlg-title">
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={() => close(false)} />
          <div className="surface bordered relative w-full max-w-sm rounded-3xl border p-6 shadow-2xl [animation:dlg-in_.16s_ease-out]">
            <span className={`grid h-12 w-12 place-items-center rounded-2xl ${ICON_BG[tone]}`}>
              <Icon size={22} />
            </span>
            <h2 id="dlg-title" className="mt-4 text-lg font-bold">{d.title}</h2>
            {d.message && <p className="muted mt-1.5 text-sm leading-relaxed">{d.message}</p>}
            <div className="mt-6 flex gap-2">
              {d.kind === "confirm" && (
                <button onClick={() => close(false)} className="surface-2 flex-1 rounded-xl py-2.5 text-sm font-semibold">
                  {d.cancelText || "Batal"}
                </button>
              )}
              <button
                ref={okRef}
                onClick={() => close(true)}
                className={`flex-1 rounded-xl py-2.5 text-sm font-bold text-white ${tone === "danger" ? "bg-red-500 hover:bg-red-600" : "bg-brand-500 hover:bg-brand-600"}`}
              >
                {d.confirmText || (d.kind === "confirm" ? "Ya, lanjutkan" : "OK")}
              </button>
            </div>
          </div>
        </div>
      )}
    </Ctx.Provider>
  );
}

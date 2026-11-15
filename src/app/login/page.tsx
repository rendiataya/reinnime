import { redirect } from "next/navigation";
import { Play } from "lucide-react";
import { auth, signIn } from "@/auth";

export const metadata = { title: "Masuk" };

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ callbackUrl?: string; error?: string }> }) {
  const session = await auth();
  const { callbackUrl, error } = await searchParams;
  const to = callbackUrl?.startsWith("/") ? callbackUrl : "/";
  if (session?.user) redirect(to);
  return (
    <div className="grid min-h-[70vh] place-items-center">
      <div className="surface bordered w-full max-w-sm rounded-3xl border p-8 text-center">
        <span className="mx-auto grid h-14 w-14 place-items-center rounded-2xl bg-brand-500 text-white">
          <Play size={26} fill="currentColor" />
        </span>
        <h1 className="mt-5 text-2xl font-extrabold">Masuk ke ReinNime</h1>
        <p className="muted mt-2 text-sm">Simpan watchlist, beri like, dan ikut berkomentar.</p>
        {error && (
          <p className="mt-4 rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
            {error === "blocked" ? "Akun ini diblokir oleh developer ReinNime." : "Gagal masuk. Coba lagi."}
          </p>
        )}
        <form
          action={async () => {
            "use server";
            await signIn("google", { redirectTo: to });
          }}
        >
          <button className="surface-2 mt-6 flex w-full items-center justify-center gap-3 rounded-full px-5 py-3 text-sm font-semibold transition hover:ring-2 hover:ring-brand-500">
            <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden>
              <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.2 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z"/>
              <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.8 1.2 7.9 3.1l5.7-5.7C34 6.1 29.3 4 24 4 16.3 4 9.7 8.3 6.3 14.7z"/>
              <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.2 0-9.6-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z"/>
              <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.2-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z"/>
            </svg>
            Lanjutkan dengan Google
          </button>
        </form>
      </div>
    </div>
  );
}

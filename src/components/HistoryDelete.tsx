"use client";
import { X } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { deleteHistoryAction } from "@/lib/actions";
import { useDialog } from "./Dialog";

export default function HistoryDelete({ animeSlug, title }: { animeSlug: string; title: string }) {
  const router = useRouter();
  const dialog = useDialog();
  const [pending, start] = useTransition();
  return (
    <button
      aria-label="Hapus dari riwayat"
      disabled={pending}
      onClick={async () => {
        const ok = await dialog.confirm({
          title: "Hapus dari riwayat?",
          message: `Riwayat & progres "${title}" akan dihapus. XP yang sudah didapat tetap ada.`,
          confirmText: "Hapus",
          tone: "danger",
        });
        if (ok) start(async () => { await deleteHistoryAction(animeSlug); router.refresh(); });
      }}
      className="muted -mr-1 -mt-1 grid h-7 w-7 shrink-0 place-items-center rounded-full hover:bg-black/10 hover:text-red-500 dark:hover:bg-white/10"
    >
      <X size={15} />
    </button>
  );
}

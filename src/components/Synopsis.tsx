"use client";
import { useState } from "react";

export default function Synopsis({ text }: { text: string }) {
  const [open, setOpen] = useState(false);
  if (!text) return <p className="muted mt-3 text-sm">Tidak ada sinopsis.</p>;
  const long = text.length > 280;
  return (
    <div className="mt-3">
      <p className={`muted text-sm leading-relaxed ${open || !long ? "" : "line-clamp-4"}`}>{text}</p>
      {long && (
        <button onClick={() => setOpen(!open)} className="mt-1 text-sm font-semibold text-brand-500 hover:underline">
          {open ? "Tampilkan lebih sedikit" : "Baca selengkapnya"}
        </button>
      )}
    </div>
  );
}

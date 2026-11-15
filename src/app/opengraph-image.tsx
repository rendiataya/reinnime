import { ImageResponse } from "next/og";

export const alt = "ReinNime — Nonton Anime Sub Indo Gratis";
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";

/** Link-preview image (WhatsApp, Discord, Google, X…) for the whole site. */
export default function OgImage() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%", height: "100%", display: "flex", alignItems: "center", gap: 56, padding: "0 90px",
          background: "radial-gradient(circle at 80% 20%, #4c1d95 0%, #0d0e12 55%)", color: "#fff", fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            width: 260, height: 260, borderRadius: 72, display: "flex", alignItems: "center", justifyContent: "center",
            background: "linear-gradient(135deg, #3b82f6, #7c3aed)", boxShadow: "0 30px 80px rgba(124,58,237,.55)",
          }}
        >
          <svg width="200" height="200" viewBox="0 0 100 100">
            <path d="M38 30 L72 50 L38 70 Z" fill="#fff" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
            <path d="M77 14 C78 21 79 22 86 23 C79 24 78 25 77 32 C76 25 75 24 68 23 C75 22 76 21 77 14 Z" fill="#fff" />
          </svg>
        </div>
        <div style={{ display: "flex", flexDirection: "column" }}>
          <div style={{ display: "flex", fontSize: 104, fontWeight: 900, letterSpacing: -3 }}>
            Rein<span style={{ color: "#60a5fa" }}>Nime</span>
          </div>
          <div style={{ fontSize: 40, color: "#cbd5e1", marginTop: 8 }}>Nonton Anime Sub Indo Gratis</div>
          <div style={{ fontSize: 28, color: "#94a3b8", marginTop: 26 }}>Episode terbaru · Batch · Movie · 360p–1080p</div>
        </div>
      </div>
    ),
    size,
  );
}

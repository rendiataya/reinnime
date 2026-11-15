import { ImageResponse } from "next/og";

export const size = { width: 180, height: 180 };
export const contentType = "image/png";

/** Home-screen icon (iOS/Android) — full-bleed version of the Play Badge logo. */
export default function AppleIcon() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          background: "linear-gradient(135deg, #3b82f6, #7c3aed)",
        }}
      >
        <svg width="150" height="150" viewBox="0 0 100 100">
          <path d="M38 30 L72 50 L38 70 Z" fill="#fff" stroke="#fff" strokeWidth="6" strokeLinejoin="round" />
          <path d="M77 14 C78 21 79 22 86 23 C79 24 78 25 77 32 C76 25 75 24 68 23 C75 22 76 21 77 14 Z" fill="#fff" />
        </svg>
      </div>
    ),
    size,
  );
}

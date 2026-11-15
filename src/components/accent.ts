export const ACCENTS = [
  { id: "red", name: "Merah", color: "#f43f5e" },
  { id: "blue", name: "Biru", color: "#3b82f6" },
  { id: "green", name: "Hijau", color: "#10b981" },
  { id: "purple", name: "Ungu", color: "#8b5cf6" },
  { id: "orange", name: "Oranye", color: "#f97316" },
  { id: "pink", name: "Pink", color: "#ec4899" },
  { id: "teal", name: "Tosca", color: "#14b8a6" },
] as const;

export const ACCENT_KEY = "reinnime-accent";

/** Runs before paint (inlined in <head>) so the saved accent never flashes. */
export const accentBootScript = `try{var a=localStorage.getItem("${ACCENT_KEY}");if(a)document.documentElement.dataset.accent=a}catch(e){}`;

export function applyAccent(id: string) {
  document.documentElement.dataset.accent = id;
  try {
    localStorage.setItem(ACCENT_KEY, id);
  } catch {}
}

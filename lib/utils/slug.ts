const TR_MAP: Record<string, string> = {
  ç: "c", ğ: "g", ı: "i", İ: "i", ö: "o", ş: "s", ü: "u",
  Ç: "c", Ğ: "g", Ö: "o", Ş: "s", Ü: "u", â: "a", Â: "a", î: "i", û: "u",
};

/** "Nova Teknoloji A.Ş." → "nova-teknoloji-a-s" */
export function slugify(input: string): string {
  return input
    .replace(/[çğıİöşüÇĞÖŞÜâÂîû]/g, (ch) => TR_MAP[ch] ?? ch)
    .normalize("NFKD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48) || "sirket";
}

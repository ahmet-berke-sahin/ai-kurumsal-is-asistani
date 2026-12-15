/** "Ayşe Nur Yılmaz" → "AN" (Türkçe büyük harf kurallarıyla) */
export function initials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((p) => p[0]?.toLocaleUpperCase("tr-TR"))
    .join("");
}

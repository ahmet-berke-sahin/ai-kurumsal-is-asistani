/**
 * Türkçe metin araması için büyük/küçük harf varyantları.
 *
 * PostgreSQL'in `insensitive` (ILIKE) karşılaştırması harf dönüşümünü veritabanının yerel
 * ayarına göre yapar. `C` yerel ayarında (yerel geliştirme veritabanı) yalnızca ASCII harfler
 * eşleşir: "çalışan" araması "Çalışan"ı bulmaz. UTF-8 yerel ayarlarında da Türkçeye özgü
 * İ/i ve I/ı çiftleri doğru eşleşmeyebilir.
 *
 * Çözüm: aranan ifadenin Türkçe kurallarla küçük harf, büyük harf, cümle ve başlık biçimleri
 * birlikte aranır (ILIKE, ASCII harflerin geri kalanını zaten eşleştirir). Böylece arama
 * veritabanının yerel ayarından bağımsız çalışır.
 */

const TR = "tr-TR";

function capitalize(word: string) {
  return word ? word.charAt(0).toLocaleUpperCase(TR) + word.slice(1) : word;
}

export function caseVariants(query: string): string[] {
  const q = query.trim();
  if (!q) return [];
  const lower = q.toLocaleLowerCase(TR);
  return [...new Set([q, lower, q.toLocaleUpperCase(TR), capitalize(lower), lower.split(/(\s+)/).map(capitalize).join("")])];
}

/**
 * Verilen alanlardan herhangi birinde ifadeyi (herhangi bir harf biçimiyle) arayan koşul.
 * Prisma `where` içinde `AND` dizisinin bir öğesi olarak kullanılmalıdır (diğer `OR`'ların üzerine yazmaz).
 */
export function textSearch<F extends string>(fields: readonly F[], query: string) {
  const variants = caseVariants(query);
  return {
    OR: fields.flatMap((field) => variants.map((v) => ({ [field]: { contains: v, mode: "insensitive" as const } }) as { [K in F]: { contains: string; mode: "insensitive" } })),
  };
}

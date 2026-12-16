/**
 * Asistan cevabındaki kaynak referanslarını düzenler.
 *
 * Modeller kaynakları farklı biçimlerde yazabilir: "[K1]", "[K1, K2]", "[K1; K2]", "[K1][K2]".
 * Arayüz tek tip "[K1][K2]" bekler. Bağlamda gönderilmemiş (uydurma) referanslar metinden silinir;
 * içinde hiç geçerli referans kalmayan köşeli parantez tamamen kaldırılır.
 */
const GROUP = /\s*\[\s*(K\d+(?:\s*[,;]\s*K\d+)*)\s*\]/g;

export function normalizeCitations(answer: string, validRefs: ReadonlySet<string>): { text: string; cited: string[] } {
  const cited: string[] = [];
  const text = answer.replace(GROUP, (match, inner: string) => {
    const refs = inner.split(/\s*[,;]\s*/).filter((r) => validRefs.has(r));
    for (const r of refs) if (!cited.includes(r)) cited.push(r);
    if (refs.length === 0) return "";
    const lead = match.startsWith(" ") || match.startsWith("\n") ? " " : "";
    return lead + refs.map((r) => `[${r}]`).join("");
  });
  return { text, cited };
}

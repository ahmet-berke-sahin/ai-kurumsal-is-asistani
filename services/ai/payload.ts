/**
 * AI'ya gönderilen kullanıcı mesajı biçimi: talimat + yapılandırılmış veri (JSON).
 * Veriyi JSON olarak ayırmak, modelin talimat ile veriyi karıştırmasını (prompt injection)
 * zorlaştırır ve demo sağlayıcının veriyi okuyabilmesini sağlar.
 */
export const PAYLOAD_MARKER = "VERİ (JSON):\n";

export function buildUserMessage(instruction: string, payload: unknown) {
  return `${instruction}\n\n${PAYLOAD_MARKER}${JSON.stringify(payload)}`;
}

export function readPayload<T>(message: string): T | null {
  const i = message.lastIndexOf(PAYLOAD_MARKER);
  if (i < 0) return null;
  try {
    return JSON.parse(message.slice(i + PAYLOAD_MARKER.length)) as T;
  } catch {
    return null;
  }
}

/** Model yanıtındaki olası ```json çitlerini temizleyip JSON olarak ayrıştırır. */
export function parseModelJson(text: string): unknown {
  const trimmed = text.trim().replace(/^```(?:json)?\s*/i, "").replace(/\s*```$/, "");
  return JSON.parse(trimmed);
}

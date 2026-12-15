/**
 * Tarayıcıdan kendi REST API'mize istek atmak için küçük yardımcı.
 * API'nin { data } / { error } yanıt biçimini çözer.
 */
export class ApiError extends Error {
  constructor(
    message: string,
    readonly code: string,
    readonly status: number,
    readonly details?: unknown,
  ) {
    super(message);
  }
}

export async function api<T>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
  const res = await fetch(path, {
    method: init.method ?? (init.body ? "POST" : "GET"),
    headers: init.body ? { "Content-Type": "application/json" } : undefined,
    body: init.body ? JSON.stringify(init.body) : undefined,
    credentials: "same-origin",
  });

  const json = (await res.json().catch(() => null)) as
    | { data: T }
    | { error: { code: string; message: string; details?: unknown } }
    | null;

  if (!res.ok || !json || "error" in json) {
    const err = json && "error" in json ? json.error : null;
    throw new ApiError(err?.message ?? "Sunucuya ulaşılamadı.", err?.code ?? "NETWORK_ERROR", res.status, err?.details);
  }
  return json.data;
}

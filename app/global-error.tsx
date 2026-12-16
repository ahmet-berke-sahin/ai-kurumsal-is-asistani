"use client";

import { appConfig } from "@/config/app.config";

/**
 * Kök düzende (app/layout.tsx) oluşan hatalar için son çare ekranı.
 * Kök düzenin yerine geçtiği için kendi <html>/<body> etiketlerini tanımlar; global stiller
 * yüklenmediğinden basit satır içi stil kullanılır (açık/koyu sistem temasına uyar).
 */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="tr">
      <body
        style={{
          margin: 0,
          minHeight: "100vh",
          display: "grid",
          placeItems: "center",
          fontFamily: "system-ui, -apple-system, 'Segoe UI', sans-serif",
          colorScheme: "light dark",
          padding: "24px",
          textAlign: "center",
        }}
      >
        <title>{`Hata · ${appConfig.name}`}</title>
        <main style={{ maxWidth: 420, display: "grid", gap: 12, justifyItems: "center" }}>
          <h1 style={{ fontSize: 20, margin: 0 }}>Uygulama yüklenemedi</h1>
          <p style={{ margin: 0, opacity: 0.75, fontSize: 14, lineHeight: 1.5 }}>
            Beklenmeyen bir hata oluştu. Verileriniz güvende; lütfen tekrar deneyin. Sorun sürerse sayfayı yenileyin.
          </p>
          <button
            type="button"
            onClick={retry}
            style={{ marginTop: 8, padding: "8px 16px", borderRadius: 8, border: "1px solid currentColor", background: "transparent", color: "inherit", cursor: "pointer", fontSize: 14 }}
          >
            Tekrar dene
          </button>
        </main>
      </body>
    </html>
  );
}

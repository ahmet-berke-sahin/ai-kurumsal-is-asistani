"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { cn } from "@/lib/utils";

/**
 * error.tsx sınırlarının ortak kurtarma ekranı.
 * Hata ayrıntısı gösterilmez: production'da sunucu hata mesajları zaten gizlenir; kod (digest) sunucu loglarıyla eşleştirme içindir.
 */
export function ErrorScreen({ error, retry, fullScreen = false }: { error: unknown; retry: () => void; fullScreen?: boolean }) {
  const digest = error instanceof Error && "digest" in error && typeof error.digest === "string" ? error.digest : null;
  return (
    <div className={cn("mx-auto flex max-w-md flex-col items-center justify-center gap-4 px-6 text-center", fullScreen ? "min-h-svh" : "py-20")}>
      <span className="grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="size-6" />
      </span>
      <h1 className="text-xl font-semibold">Bir şeyler ters gitti</h1>
      <p className="text-sm text-muted-foreground">Sayfa yüklenirken beklenmeyen bir hata oluştu. Verileriniz güvende; lütfen tekrar deneyin.</p>
      {/* retry(): sayfanın sunucu verisini yeniden çekerek dener (geçici bağlantı/veritabanı hataları için). */}
      <Button onClick={retry}>Tekrar dene</Button>
      {digest && <p className="text-xs text-muted-foreground">Hata kodu: {digest}</p>}
    </div>
  );
}

"use client";

import { AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

/** Uygulama alanındaki beklenmeyen hatalar için kurtarma ekranı. */
export default function AppError({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-4 py-20 text-center">
      <span className="grid size-12 place-items-center rounded-full bg-destructive/10 text-destructive">
        <AlertTriangle className="size-6" />
      </span>
      <h1 className="text-xl font-semibold">Bir şeyler ters gitti</h1>
      <p className="text-sm text-muted-foreground">
        Sayfa yüklenirken beklenmeyen bir hata oluştu. Verileriniz güvende; lütfen tekrar deneyin.
      </p>
      <Button onClick={reset}>Tekrar dene</Button>
    </div>
  );
}

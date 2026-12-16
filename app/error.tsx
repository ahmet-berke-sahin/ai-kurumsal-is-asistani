"use client";

import { ErrorScreen } from "@/components/feedback/error-screen";

/** Uygulama alanı dışındaki sayfalar (giriş, kayıt, davet, başlangıç) için kurtarma ekranı. */
export default function RootError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} fullScreen />;
}

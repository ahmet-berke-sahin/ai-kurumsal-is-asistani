"use client";

import { ErrorScreen } from "@/components/feedback/error-screen";

/** Uygulama alanındaki (menü ve üst bar korunur) beklenmeyen hatalar için kurtarma ekranı. */
export default function AppError({ error, retry }: { error: unknown; retry: () => void }) {
  return <ErrorScreen error={error} retry={retry} />;
}

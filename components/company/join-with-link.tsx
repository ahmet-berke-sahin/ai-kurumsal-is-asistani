"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

const TOKEN_RE = /([A-Za-z0-9_-]{32,64})\/?$/;

/** Davet bağlantısını yapıştırıp davet sayfasına gitme. */
export function JoinWithLink() {
  const router = useRouter();
  const [error, setError] = useState<string | null>(null);

  function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const value = String(new FormData(event.currentTarget).get("link") ?? "").trim();
    const match = value.match(TOKEN_RE);
    if (!match) {
      setError("Geçerli bir davet bağlantısı yapıştırın.");
      return;
    }
    setError(null);
    router.push(`/davet/${match[1]}`);
  }

  return (
    <form onSubmit={onSubmit} className="grid gap-1.5">
      <Label htmlFor="link">Davet bağlantısı</Label>
      <div className="flex gap-2">
        <Input id="link" name="link" placeholder="https://.../davet/..." aria-invalid={Boolean(error)} />
        <Button type="submit" variant="secondary">
          Aç
        </Button>
      </div>
      {error && <p className="text-xs text-destructive">{error}</p>}
    </form>
  );
}

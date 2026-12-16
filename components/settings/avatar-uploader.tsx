"use client";

import { useRouter } from "next/navigation";
import { useRef, useState } from "react";
import { Camera, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Button } from "@/components/ui/button";
import { api } from "@/lib/api/client";
import { ACCEPTED_IMAGE_TYPES as ACCEPTED, MAX_IMAGE_INPUT_BYTES as MAX_INPUT_BYTES, toSquareDataUrl } from "@/lib/utils/image";

const SIZE = 256;

export function AvatarUploader({ name, image }: { name: string; image: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(image);
  const [pending, setPending] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED.includes(file.type)) return toast.error("Lütfen PNG, JPEG veya WebP bir görsel seçin.");
    if (file.size > MAX_INPUT_BYTES) return toast.error("Görsel 8 MB'tan küçük olmalı.");
    setPending(true);
    try {
      // Tarayıcıda 256×256 kare olarak kırpılır; sunucuya yalnızca küçük bir görsel gider.
      const dataUrl = await toSquareDataUrl(file, SIZE, "cover");
      await api("/api/me/avatar", { method: "PUT", body: { dataUrl } });
      setPreview(dataUrl);
      toast.success("Profil fotoğrafı güncellendi.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Fotoğraf yüklenemedi.");
    } finally {
      setPending(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setPending(true);
    try {
      await api("/api/me/avatar", { method: "DELETE" });
      setPreview(null);
      toast.success("Profil fotoğrafı kaldırıldı.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <UserAvatar user={{ name, image: preview }} className="size-16 text-lg" />
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <Camera />}
            Fotoğraf yükle
          </Button>
          {preview && (
            <Button type="button" variant="ghost" size="sm" onClick={remove} disabled={pending}>
              <Trash2 />
              Kaldır
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">PNG, JPEG veya WebP. Görsel kare olarak kırpılır.</p>
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-label="Profil fotoğrafı seç"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  );
}

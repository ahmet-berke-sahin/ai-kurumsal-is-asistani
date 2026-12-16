"use client";

import { useRouter } from "next/navigation";
import { useRef, useState, type FormEvent } from "react";
import { ImagePlus, Loader2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { api } from "@/lib/api/client";
import { ACCEPTED_IMAGE_TYPES, MAX_IMAGE_INPUT_BYTES, toSquareDataUrl } from "@/lib/utils/image";
import { initials } from "@/lib/utils/initials";
import { updateCompanySchema } from "@/lib/validations/company";

/** Şirket adı ve açıklaması (yalnızca ADMIN'e gösterilir; sunucu ayrıca denetler). */
export function CompanySettingsForm({ name, description }: { name: string; description: string | null }) {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const parsed = updateCompanySchema.safeParse({ name: data.get("name"), description: data.get("description") });
    if (!parsed.success) return setErrors(fieldErrors(parsed.error.issues));
    setErrors({});
    setPending(true);
    try {
      await api("/api/companies/current", { method: "PATCH", body: parsed.data });
      toast.success("Şirket bilgileri güncellendi.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Şirket bilgileri güncellenemedi.");
    } finally {
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField id="name" label="Şirket adı" defaultValue={name} error={errors.name} disabled={pending} maxLength={80} />
      <div className="grid gap-1.5">
        <Label htmlFor="description">Açıklama</Label>
        <Textarea
          id="description"
          name="description"
          defaultValue={description ?? ""}
          rows={4}
          maxLength={500}
          placeholder="Şirketinizi birkaç cümleyle tanıtın."
          aria-invalid={Boolean(errors.description)}
          disabled={pending}
        />
        {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
      </div>
      <div>
        <Button type="submit" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />}
          Değişiklikleri kaydet
        </Button>
      </div>
    </form>
  );
}

/** Şirket logosu: tarayıcıda 128×128'e sığdırılır (kırpılmaz) ve WebP olarak gönderilir. */
export function CompanyLogoUploader({ name, logoUrl }: { name: string; logoUrl: string | null }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [preview, setPreview] = useState(logoUrl);
  const [pending, setPending] = useState(false);

  async function onFile(file: File | undefined) {
    if (!file) return;
    if (!ACCEPTED_IMAGE_TYPES.includes(file.type)) return toast.error("Lütfen PNG, JPEG veya WebP bir görsel seçin.");
    if (file.size > MAX_IMAGE_INPUT_BYTES) return toast.error("Görsel 8 MB'tan küçük olmalı.");
    setPending(true);
    try {
      const dataUrl = await toSquareDataUrl(file, 128, "contain");
      await api("/api/companies/current/logo", { method: "PUT", body: { dataUrl } });
      setPreview(dataUrl);
      toast.success("Şirket logosu güncellendi.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Logo yüklenemedi.");
    } finally {
      setPending(false);
      if (input.current) input.current.value = "";
    }
  }

  async function remove() {
    setPending(true);
    try {
      await api("/api/companies/current/logo", { method: "DELETE" });
      setPreview(null);
      toast.success("Şirket logosu kaldırıldı.");
      router.refresh();
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "İşlem başarısız.");
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="flex flex-wrap items-center gap-4">
      <span className="grid size-16 shrink-0 place-items-center overflow-hidden rounded-xl border bg-muted text-lg font-semibold text-muted-foreground">
        {/* Data URL olduğu için next/image optimizasyonu gerekmez. */}
        {/* eslint-disable-next-line @next/next/no-img-element */}
        {preview ? <img src={preview} alt={`${name} logosu`} className="size-full object-contain" /> : initials(name)}
      </span>
      <div className="grid gap-2">
        <div className="flex flex-wrap gap-2">
          <Button type="button" variant="outline" size="sm" onClick={() => input.current?.click()} disabled={pending}>
            {pending ? <Loader2 className="animate-spin" /> : <ImagePlus />}
            Logo yükle
          </Button>
          {preview && (
            <Button type="button" variant="ghost" size="sm" onClick={remove} disabled={pending}>
              <Trash2 />
              Kaldır
            </Button>
          )}
        </div>
        <p className="text-xs text-muted-foreground">PNG, JPEG veya WebP. Logo kırpılmadan kareye sığdırılır; menüde şirket adının yanında görünür.</p>
      </div>
      <input
        ref={input}
        type="file"
        accept={ACCEPTED_IMAGE_TYPES.join(",")}
        className="sr-only"
        tabIndex={-1}
        aria-label="Şirket logosu seç"
        onChange={(e) => onFile(e.target.files?.[0])}
      />
    </div>
  );
}

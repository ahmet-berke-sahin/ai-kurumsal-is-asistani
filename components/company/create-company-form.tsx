"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { Loader2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { FormField, fieldErrors } from "@/components/forms/form-field";
import { api } from "@/lib/api/client";
import { createCompanySchema } from "@/lib/validations/company";

export function CreateCompanyForm() {
  const router = useRouter();
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [pending, setPending] = useState(false);

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const parsed = createCompanySchema.safeParse(Object.fromEntries(new FormData(event.currentTarget)));
    if (!parsed.success) {
      setErrors(fieldErrors(parsed.error.issues));
      return;
    }
    setErrors({});
    setPending(true);
    try {
      const company = await api<{ name: string }>("/api/companies", { body: parsed.data });
      toast.success(`${company.name} oluşturuldu.`);
      router.replace("/genel-bakis");
      router.refresh();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Şirket oluşturulamadı.");
      setPending(false);
    }
  }

  return (
    <form onSubmit={onSubmit} noValidate className="grid gap-4">
      <FormField id="name" label="Şirket adı" placeholder="Örn. Nova Teknoloji" error={errors.name} disabled={pending} />
      <div className="grid gap-1.5">
        <Label htmlFor="description">Kısa açıklama (isteğe bağlı)</Label>
        <Textarea
          id="description"
          name="description"
          rows={3}
          maxLength={500}
          placeholder="Şirketinizin faaliyet alanı"
          aria-invalid={Boolean(errors.description)}
          disabled={pending}
        />
        {errors.description && <p className="text-xs text-destructive">{errors.description}</p>}
      </div>
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />}
        Şirketi oluştur
      </Button>
    </form>
  );
}

"use client";

import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";

/** Radix Select boş değeri desteklemediği için "seçim yok" bu sabitle temsil edilir. */
export const NONE = "__none__";

/** Opsiyonel tekli seçim (proje, sorumlu vb.). value null → "seçim yok". */
export function OptionSelect({
  id,
  value,
  onChange,
  options,
  noneLabel,
  placeholder,
  disabled,
  ariaLabel,
}: {
  id?: string;
  ariaLabel?: string;
  value: string | null;
  onChange: (value: string | null) => void;
  options: { id: string; name: string }[];
  noneLabel?: string;
  placeholder?: string;
  disabled?: boolean;
}) {
  return (
    <Select value={value ?? NONE} onValueChange={(v) => onChange(v === NONE ? null : v)} disabled={disabled}>
      <SelectTrigger id={id} className="w-full" aria-label={ariaLabel}>
        <SelectValue placeholder={placeholder} />
      </SelectTrigger>
      <SelectContent>
        {noneLabel && <SelectItem value={NONE}>{noneLabel}</SelectItem>}
        {options.map((o) => (
          <SelectItem key={o.id} value={o.id}>
            {o.name}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

/** Sabit seçenekli (enum) seçim. */
export function EnumSelect<T extends string>({
  id,
  value,
  onChange,
  labels,
  disabled,
  className,
}: {
  id?: string;
  value: T;
  onChange: (value: T) => void;
  labels: Record<T, string>;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Select value={value} onValueChange={(v) => onChange(v as T)} disabled={disabled}>
      <SelectTrigger id={id} className={className ?? "w-full"}>
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {(Object.keys(labels) as T[]).map((k) => (
          <SelectItem key={k} value={k}>
            {labels[k]}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}

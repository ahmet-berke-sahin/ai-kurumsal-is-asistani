"use client";

import { useState } from "react";
import { Plus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

/** Satır satır liste girişi (tamamlanan işler, kararlar vb.). */
export function ItemsInput({
  id,
  items,
  onChange,
  placeholder,
  addLabel = "Satır ekle",
  disabled,
  max = 30,
}: {
  id: string;
  items: string[];
  onChange: (items: string[]) => void;
  placeholder?: string;
  addLabel?: string;
  disabled?: boolean;
  max?: number;
}) {
  // Yeni eklenen satır otomatik odak alır (klavyeyle hızlı giriş).
  const [focusIndex, setFocusIndex] = useState<number | null>(null);
  function insertAt(index: number) {
    onChange([...items.slice(0, index), "", ...items.slice(index)]);
    setFocusIndex(index);
  }
  return (
    <div className="grid gap-2">
      {items.map((item, i) => (
        <div key={i} className="flex gap-2">
          <Input
            id={i === 0 ? id : undefined}
            autoFocus={i === focusIndex}
            value={item}
            placeholder={placeholder}
            maxLength={300}
            disabled={disabled}
            aria-label={`${i + 1}. satır`}
            onChange={(e) => onChange(items.map((v, j) => (j === i ? e.target.value : v)))}
            onKeyDown={(e) => {
              if (e.key === "Enter") {
                e.preventDefault();
                if (items.length < max) insertAt(i + 1);
              }
            }}
          />
          <Button type="button" variant="ghost" size="icon" aria-label={`${i + 1}. satırı kaldır`} disabled={disabled} onClick={() => onChange(items.filter((_, j) => j !== i))}>
            <X />
          </Button>
        </div>
      ))}
      {items.length < max && (
        <Button type="button" variant="outline" size="sm" className="justify-self-start" disabled={disabled} onClick={() => insertAt(items.length)}>
          <Plus />
          {addLabel}
        </Button>
      )}
    </div>
  );
}

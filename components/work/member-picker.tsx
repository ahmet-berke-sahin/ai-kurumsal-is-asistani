"use client";

import { useMemo, useState } from "react";
import { ChevronsUpDown, Search } from "lucide-react";
import { UserAvatar } from "@/components/layout/user-avatar";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";

export type PickerMember = { id: string; name: string; image: string | null; jobTitle?: string | null };

/** Çoklu kişi seçici: arama + onay kutuları. `locked` kişiler seçili gelir ve kaldırılamaz. */
export function MemberPicker({
  id,
  members,
  value,
  onChange,
  locked = [],
  placeholder = "Kişi seçin",
  disabled,
}: {
  id?: string;
  members: PickerMember[];
  value: string[];
  onChange: (ids: string[]) => void;
  locked?: string[];
  placeholder?: string;
  disabled?: boolean;
}) {
  const [query, setQuery] = useState("");
  const filtered = useMemo(() => {
    const q = query.trim().toLocaleLowerCase("tr-TR");
    return q ? members.filter((m) => m.name.toLocaleLowerCase("tr-TR").includes(q)) : members;
  }, [members, query]);
  const selected = members.filter((m) => value.includes(m.id));

  function toggle(memberId: string, checked: boolean) {
    if (locked.includes(memberId)) return;
    onChange(checked ? [...value, memberId] : value.filter((v) => v !== memberId));
  }

  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button id={id} type="button" variant="outline" className="h-auto min-h-9 w-full justify-between font-normal" disabled={disabled}>
          <span className="flex min-w-0 flex-wrap items-center gap-1 py-0.5 text-left">
            {selected.length === 0 ? (
              <span className="text-muted-foreground">{placeholder}</span>
            ) : selected.length <= 3 ? (
              selected.map((m) => (
                <span key={m.id} className="rounded bg-muted px-1.5 py-0.5 text-xs">
                  {m.name}
                </span>
              ))
            ) : (
              <span className="text-sm">{selected.length} kişi seçildi</span>
            )}
          </span>
          <ChevronsUpDown className="size-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-(--radix-popover-trigger-width) min-w-64 p-0">
        <div className="flex items-center gap-2 border-b px-3">
          <Search className="size-4 text-muted-foreground" />
          <Input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ara…"
            className="h-9 border-0 px-0 shadow-none focus-visible:ring-0"
            aria-label="Kişi ara"
          />
        </div>
        <ul className="max-h-64 overflow-y-auto p-1">
          {filtered.length === 0 && <li className="px-3 py-6 text-center text-sm text-muted-foreground">Sonuç yok.</li>}
          {filtered.map((m) => {
            const checked = value.includes(m.id);
            return (
              <li key={m.id}>
                <label className="flex cursor-pointer items-center gap-2.5 rounded-md px-2 py-1.5 hover:bg-muted has-disabled:cursor-not-allowed has-disabled:opacity-70">
                  <Checkbox checked={checked} disabled={locked.includes(m.id)} onCheckedChange={(c) => toggle(m.id, c === true)} />
                  <UserAvatar user={m} className="size-6 text-[10px]" />
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm">{m.name}</span>
                    {m.jobTitle && <span className="block truncate text-xs text-muted-foreground">{m.jobTitle}</span>}
                  </span>
                </label>
              </li>
            );
          })}
        </ul>
      </PopoverContent>
    </Popover>
  );
}

import Link from "next/link";
import { Fragment, type ReactNode } from "react";
import type { ChatSource } from "./types";

/**
 * Asistan cevapları için küçük ve GÜVENLİ markdown işleyici.
 * HTML hiçbir zaman sayfaya enjekte edilmez (dangerouslySetInnerHTML yok); yalnızca
 * paragraf, madde listesi, ### başlık, **kalın** ve [K1] kaynak referansları React öğelerine çevrilir.
 * Bilinmeyen kaynak referansları gösterilmez.
 */
export function Markdown({ text, sources }: { text: string; sources: ChatSource[] }) {
  const byRef = new Map(sources.map((s, i) => [s.ref, { ...s, n: i + 1 }]));
  const blocks: ReactNode[] = [];
  let list: { ordered: boolean; items: string[] } | null = null;
  let para: string[] = [];

  const flushPara = () => {
    if (para.length) blocks.push(<p key={blocks.length}>{inline(para.join(" "), byRef)}</p>);
    para = [];
  };
  const flushList = () => {
    if (!list) return;
    const Tag = list.ordered ? "ol" : "ul";
    blocks.push(
      <Tag key={blocks.length} className={list.ordered ? "list-decimal space-y-1 pl-5" : "list-disc space-y-1 pl-5"}>
        {list.items.map((item, i) => <li key={i}>{inline(item, byRef)}</li>)}
      </Tag>,
    );
    list = null;
  };

  for (const raw of text.split("\n")) {
    const line = raw.trimEnd();
    const bullet = line.match(/^\s*[-*•]\s+(.*)$/);
    const ordered = line.match(/^\s*\d+[.)]\s+(.*)$/);
    const heading = line.match(/^#{1,4}\s+(.*)$/);
    if (bullet || ordered) {
      flushPara();
      const isOrdered = Boolean(ordered);
      if (list && list.ordered !== isOrdered) flushList();
      list ??= { ordered: isOrdered, items: [] };
      list.items.push((bullet ?? ordered)![1]);
    } else if (heading) {
      flushPara();
      flushList();
      blocks.push(<h4 key={blocks.length} className="font-semibold">{inline(heading[1], byRef)}</h4>);
    } else if (!line.trim()) {
      flushPara();
      flushList();
    } else {
      flushList();
      para.push(line.trim());
    }
  }
  flushPara();
  flushList();
  return <div className="grid gap-2.5 text-sm leading-relaxed">{blocks}</div>;
}

function inline(text: string, byRef: Map<string, ChatSource & { n: number }>): ReactNode[] {
  return text.split(/(\*\*[^*]+\*\*|\[K\d+(?:\s*[,;]\s*K\d+)*\](?:\s*,?\s*\[K\d+(?:\s*[,;]\s*K\d+)*\])*)/g).map((part, i) => {
    if (/^\*\*[^*]+\*\*$/.test(part)) return <strong key={i}>{part.slice(2, -2)}</strong>;
    if (/^\[K\d+\]/.test(part)) {
      const refs = [...part.matchAll(/K\d+/g)].map((m) => byRef.get(m[0])).filter((s) => s !== undefined);
      return (
        <Fragment key={i}>
          {refs.map((s) => (
            <Link
              key={s.ref}
              href={s.href}
              title={s.title}
              className="mx-0.5 inline-flex h-4 min-w-4 items-center justify-center rounded bg-brand/15 px-1 align-text-top text-[10px] font-semibold text-brand hover:bg-brand/25"
            >
              {s.n}
            </Link>
          ))}
        </Fragment>
      );
    }
    return <Fragment key={i}>{part}</Fragment>;
  });
}

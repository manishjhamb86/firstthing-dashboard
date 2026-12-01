"use client";

import { usePathname, useRouter } from "next/navigation";
import { useState } from "react";

/** Search, society and kind — kept in the address so a filtered list is a link (2026-12-01). */
export function EmailFilters({
  q, society, kind, societies, kinds,
}: {
  q: string; society: string; kind: string;
  societies: { id: string; name: string }[];
  kinds: { value: string; label: string }[];
}) {
  const router = useRouter();
  const path = usePathname();
  const [text, setText] = useState(q);
  const go = (next: { q?: string; society?: string; kind?: string }) => {
    const p = new URLSearchParams();
    const v = { q: text, society, kind, ...next };
    if (v.q) p.set("q", v.q);
    if (v.society) p.set("society", v.society);
    if (v.kind) p.set("kind", v.kind);
    router.replace(`${path}${p.size ? `?${p}` : ""}`);
  };
  return (
    <form className="mb-4 flex flex-wrap gap-2" onSubmit={(e) => { e.preventDefault(); go({ q: text }); }}>
      <input className="field" style={{ maxWidth: 320 }} type="search" placeholder="Search subject, recipient or society" value={text} onChange={(e) => setText(e.target.value)} aria-label="Search emails" />
      <select className="field field-auto" value={society} onChange={(e) => go({ society: e.target.value })} aria-label="Society">
        <option value="">All societies</option>
        {societies.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
      </select>
      <select className="field field-auto" value={kind} onChange={(e) => go({ kind: e.target.value })} aria-label="Kind">
        <option value="">All kinds</option>
        {kinds.map((k) => <option key={k.value} value={k.value}>{k.label}</option>)}
      </select>
      <button type="submit" className="btn-secondary">Search</button>
    </form>
  );
}

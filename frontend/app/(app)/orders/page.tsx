"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, badge, STATUSES } from "@/lib/api";
import { useT } from "@/lib/i18n";

export default function Orders() {
  const { t } = useT(); const [rows, setRows] = useState<any[] | null>(null); const [q, setQ] = useState(""); const [st, setSt] = useState("");
  useEffect(() => { const h = setTimeout(() => api(`/orders/?q=${encodeURIComponent(q)}&status=${st}`).then(setRows).catch(() => setRows([])), 250); return () => clearTimeout(h); }, [q, st]);
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap gap-2"><input className="input flex-1" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
        <select className="input w-auto" value={st} onChange={(e) => setSt(e.target.value)}><option value="">{t("status")}</option>{STATUSES.map((s) => <option key={s} value={s}>{t("s_" + s)}</option>)}</select>
        <Link href="/orders/new" className="btn">{t("newOrder")}</Link></div>
      <div className="card p-0">{rows === null ? <p className="p-4">…</p> : rows.length === 0 ? <p className="p-4 text-slate-500">{t("noData")}</p> : rows.map((o) => (
        <Link key={o.id} href={`/orders/${o.id}`} className="flex items-center justify-between border-b p-3 last:border-0">
          <span><b>{o.number}</b><br /><span className="text-sm text-slate-500">{o.customer.name} · {o.expected_delivery}</span></span>
          <span className={`rounded-full px-2 py-0.5 text-xs ${badge[o.status]}`}>{t("s_" + o.status)}</span></Link>))}</div>
    </div>
  );
}

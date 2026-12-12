"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { api, badge } from "@/lib/api";
import { useT } from "@/lib/i18n";

export default function Dashboard() {
  const { t } = useT(); const [d, setD] = useState<any>(null); const [err, setErr] = useState("");
  useEffect(() => { api("/dashboard/").then(setD).catch((e) => setErr(e.message)); }, []);
  if (err) return <p className="text-red-600">{err}</p>;
  if (!d) return <p className="text-slate-500">…</p>;
  const cards = [["total", d.total], ["new", d.new], ["inProgress", d.in_progress], ["ready", d.ready], ["delivered", d.delivered]];
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">{cards.map(([k, v]) => <div key={k as string} className="card"><div className="text-2xl font-bold">{v}</div><div className="text-sm text-slate-500">{t(k as string)}</div></div>)}</div>
      {d.needs_attention > 0 && <Link href="/inbox" className="block rounded-lg bg-amber-100 p-3 text-amber-900">⚠ {t("attention")}: {d.needs_attention}</Link>}
      <div className="card"><div className="mb-2 flex items-center justify-between"><h2 className="font-semibold">{t("recent")}</h2><Link href="/orders/new" className="btn">{t("newOrder")}</Link></div>
        {d.recent.length === 0 ? <p className="text-slate-500">{t("noData")}</p> : d.recent.map((o: any) => (
          <Link key={o.id} href={`/orders/${o.id}`} className="flex items-center justify-between border-t py-3"><span><b>{o.number}</b> · {o.customer.name}</span><span className={`rounded-full px-2 py-0.5 text-xs ${badge[o.status]}`}>{t("s_" + o.status)}</span></Link>))}
      </div>
    </div>
  );
}

"use client";
import { useCallback, useEffect, useState } from "react";
import { api, isValidMobile } from "@/lib/api";
import { useT } from "@/lib/i18n";

export default function Customers() {
  const { t } = useT(); const [rows, setRows] = useState<any[] | null>(null); const [q, setQ] = useState("");
  const [f, setF] = useState({ name: "", mobile: "+91", address: "" }); const [msg, setMsg] = useState("");
  const load = useCallback(() => api(`/customers/?q=${encodeURIComponent(q)}`).then(setRows).catch(() => setRows([])), [q]);
  useEffect(() => { const h = setTimeout(load, 250); return () => clearTimeout(h); }, [load]);
  async function add() {
    setMsg("");
    if (!f.name.trim() || !isValidMobile(f.mobile)) return setMsg(t("mobile"));
    try { await api("/customers/", { body: f }); setF({ name: "", mobile: "+91", address: "" }); load(); } catch (e: any) { setMsg(e.message); }
  }
  return (
    <div className="space-y-4">
      <div className="card grid gap-3 sm:grid-cols-4">
        <input className="input" placeholder={t("name")} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <input className="input" inputMode="tel" placeholder={t("mobile")} value={f.mobile} onChange={(e) => setF({ ...f, mobile: e.target.value })} />
        <input className="input" placeholder={t("address")} value={f.address} onChange={(e) => setF({ ...f, address: e.target.value })} />
        <button className="btn" onClick={add}>{t("add")}</button>{msg && <p className="text-sm text-red-600 sm:col-span-4">{msg}</p>}</div>
      <input className="input" placeholder={t("search")} value={q} onChange={(e) => setQ(e.target.value)} />
      <div className="card p-0">{rows === null ? <p className="p-4">…</p> : rows.length === 0 ? <p className="p-4 text-slate-500">{t("noData")}</p> : rows.map((c) => (
        <div key={c.id} className="flex justify-between border-b p-3 last:border-0"><span><b>{c.name}</b><br /><span className="text-sm text-slate-500">{c.mobile} {c.address && "· " + c.address}</span></span><span className="text-sm text-slate-500">{c.orders_count} {t("orders")}</span></div>))}</div>
    </div>
  );
}

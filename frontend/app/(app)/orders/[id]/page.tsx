"use client";
import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, badge, STATUSES } from "@/lib/api";
import { useT } from "@/lib/i18n";

export default function OrderPage() {
  const { id } = useParams<{ id: string }>(); const { t } = useT();
  const [o, setO] = useState<any>(null); const [err, setErr] = useState(""); const [link, setLink] = useState("");
  const load = useCallback(() => api(`/orders/${id}/`).then(setO).catch((e) => setErr(e.message)), [id]);
  useEffect(() => { load(); setLink(sessionStorage.getItem("track:" + id) || ""); }, [id, load]);
  if (err) return <p className="text-red-600">{err}</p>;
  if (!o) return <p>…</p>;
  const act = (fn: () => Promise<any>) => fn().then(load).catch((e) => setErr(e.message));
  return (
    <div className="space-y-4">
      <div className="card"><div className="flex items-start justify-between"><div><h1 className="text-lg font-bold">{o.number}</h1>
        <p>{o.customer.name} · {o.customer.mobile}</p><p className="text-sm text-slate-500">{t("expected")}: {o.expected_delivery}</p></div>
        <span className={`rounded-full px-2 py-0.5 text-xs ${badge[o.status]}`}>{t("s_" + o.status)}</span></div></div>
      <div className="card"><h2 className="mb-2 font-semibold">{t("status")}</h2>
        <div className="flex flex-wrap gap-2">{STATUSES.map((s) => <button key={s} disabled={s === o.status} className={s === o.status ? "btn" : "btn-2"}
          onClick={() => act(() => api(`/orders/${id}/set_status/`, { body: { status: s } }))}>{t("s_" + s)}</button>)}</div></div>
      <div className="card"><h2 className="mb-2 font-semibold">{t("garment")}</h2>{o.items.map((i: any) => (
        <div key={i.id} className="border-t py-2 text-sm"><b>{i.quantity} × {i.garment_type}</b> {[i.colour, i.design].filter(Boolean).join(" · ")}
          {i.measurements && <p className="whitespace-pre-line text-slate-600">{i.measurements}</p>}{i.instructions && <p className="text-slate-600">{i.instructions}</p>}
          {i.photo && <a href={i.photo} target="_blank"><img src={i.photo} alt="" className="mt-2 h-24 rounded" /></a>}</div>))}</div>
      <div className="card"><h2 className="mb-2 font-semibold">{t("trackLink")}</h2>
        {link && <div className="mb-2 flex gap-2"><input readOnly className="input" value={link} /><button className="btn-2" onClick={() => navigator.clipboard.writeText(link)}>{t("copy")}</button></div>}
        <button className="btn-2" onClick={() => act(async () => { const r = await api(`/orders/${id}/regenerate_tracking/`, { method: "POST" }); sessionStorage.setItem("track:" + id, r.tracking_url); setLink(r.tracking_url); })}>{t("newLink")}</button></div>
      <div className="card"><h2 className="mb-2 font-semibold">{t("messages")}</h2>{o.notifications.length === 0 && <p className="text-slate-500">{t("noData")}</p>}
        {o.notifications.map((n: any) => <div key={n.id} className="flex items-center justify-between border-t py-2 text-sm"><span>{n.kind} — <b className={n.status === "FAILED" ? "text-red-600" : "text-green-700"}>{n.status}</b> {n.error && <i className="text-slate-500">{n.error}</i>}</span>
          {n.status === "FAILED" && <button className="btn-2" onClick={() => act(() => api(`/orders/${id}/notifications/${n.id}/retry/`, { method: "POST" }))}>{t("retry")}</button>}</div>)}</div>
      <div className="card"><h2 className="mb-2 font-semibold">{t("history")}</h2>{o.history.map((h: any, i: number) => <p key={i} className="border-t py-1 text-sm">{new Date(h.at).toLocaleString()} — {t("s_" + h.status)}</p>)}</div>
    </div>
  );
}

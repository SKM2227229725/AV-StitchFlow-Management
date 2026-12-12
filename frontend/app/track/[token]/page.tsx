"use client";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, badge } from "@/lib/api";
import { useT } from "@/lib/i18n";

export default function Track() {
  const { token } = useParams<{ token: string }>(); const { t, lang, setLang } = useT();
  const [d, setD] = useState<any>(null); const [bad, setBad] = useState(false);
  useEffect(() => { api(`/track/${encodeURIComponent(token)}/`, { auth: false }).then(setD).catch(() => setBad(true)); }, [token]);
  return (
    <div className="mx-auto max-w-md space-y-3 p-4">
      <div className="flex justify-end"><button className="text-sm text-slate-600" onClick={() => setLang(lang === "en" ? "hi" : "en")}>{lang === "en" ? "हिन्दी" : "English"}</button></div>
      {bad ? <div className="card text-center">{t("notFound")}</div> : !d ? <p>…</p> : (<>
        <div className="card"><p className="text-sm text-slate-500">{d.shop_name}</p><h1 className="text-xl font-bold">{d.order_number}</h1>
          <span className={`mt-2 inline-block rounded-full px-3 py-1 text-sm ${badge[d.status]}`}>{t("s_" + d.status)}</span>
          <p className="mt-3 text-sm">{t("expected")}: <b>{d.expected_delivery}</b></p>
          {d.latest_update && <p className="text-sm">{t("latest")}: {t("s_" + d.status)} ({new Date(d.latest_update.at).toLocaleString()})</p>}</div>
        <div className="card"><h2 className="mb-2 font-semibold">{t("garment")}</h2>{d.items.map((i: any, k: number) => <p key={k} className="border-t py-1 text-sm">{i.quantity} × {i.garment_type} {[i.colour, i.design].filter(Boolean).join(" · ")}</p>)}</div>
        {d.shop_phone && <p className="text-center text-sm text-slate-500">{d.shop_name}: {d.shop_phone}</p>}</>)}
    </div>
  );
}

"use client";
import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

export default function Settings() {
  const { t, lang, setLang } = useT(); const [s, setS] = useState<any>(null); const [err, setErr] = useState("");
  const poll = useCallback(() => api("/whatsapp/status/").then((r) => { setS(r); setErr(""); }).catch((e) => setErr(e.message)), []);
  useEffect(() => { poll(); const h = setInterval(poll, 3000); return () => clearInterval(h); }, [poll]);
  const call = (p: string, body?: object) => api(p, { method: "POST", body: body ?? {} }).then(poll).catch((e) => setErr(e.message));
  const on = s?.status === "connected";
  return (
    <div className="space-y-4">
      <div className="card"><h2 className="mb-2 font-semibold">WhatsApp</h2>
        <p className="mb-3">{on ? <span className="font-semibold text-green-700">● {t("connected")} · +{s.phone}</span> : <span className="font-semibold text-red-600">● {t("disconnected")}{s?.status === "unavailable" ? " (connector offline)" : ""}</span>}</p>
        {s?.qr && <div className="mb-3 inline-block rounded-lg border bg-white p-3"><QRCodeSVG value={s.qr} size={220} /></div>}
        {(s?.qr || s?.status === "connecting") && <p className="mb-3 text-sm">{t("qrHelp")}</p>}
        <div className="flex flex-wrap gap-2">
          {!on && <button className="btn" onClick={() => call("/whatsapp/connect/")}>{t("connect")}</button>}
          <button className="btn-2" onClick={() => call("/whatsapp/connect/", { force: true })}>{t("reconnect")}</button>
          {(on || s?.qr) && <button className="btn-2" onClick={() => confirm(t("disconnect") + "?") && call("/whatsapp/disconnect/")}>{t("disconnect")}</button>}</div>
        {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
        <p className="mt-4 rounded-lg bg-amber-50 p-3 text-sm text-amber-900">⚠ {t("warn")}</p></div>
      <div className="card"><h2 className="mb-2 font-semibold">{t("language")}</h2>
        <div className="flex gap-2"><button className={lang === "en" ? "btn" : "btn-2"} onClick={() => setLang("en")}>English</button><button className={lang === "hi" ? "btn" : "btn-2"} onClick={() => setLang("hi")}>हिन्दी</button></div></div>
    </div>
  );
}

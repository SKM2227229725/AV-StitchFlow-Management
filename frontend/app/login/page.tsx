"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

export default function Login() {
  const { t } = useT(); const router = useRouter();
  const [u, setU] = useState(""); const [p, setP] = useState(""); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  return (
    <div className="flex min-h-screen items-center justify-center bg-slate-50 p-4">
      <div className="card w-full max-w-sm space-y-3">
        <h1 className="text-xl font-bold text-indigo-700">AV StitchFlow</h1>
        <div><label className="lbl">{t("username")}</label><input className="input" value={u} onChange={(e) => setU(e.target.value)} autoCapitalize="none" /></div>
        <div><label className="lbl">{t("password")}</label><input className="input" type="password" value={p} onChange={(e) => setP(e.target.value)} onKeyDown={(e) => e.key === "Enter" && (document.getElementById("go") as HTMLButtonElement).click()} /></div>
        {err && <p className="text-sm text-red-600">{err}</p>}
        <button id="go" className="btn w-full" disabled={busy} onClick={async () => {
          setBusy(true); setErr("");
          try { const r = await api("/auth/login/", { body: { username: u, password: p }, auth: false }); localStorage.setItem("token", r.token); router.replace("/"); }
          catch (e: any) { setErr(e.message); } finally { setBusy(false); }
        }}>{t("login")}</button>
      </div>
    </div>
  );
}

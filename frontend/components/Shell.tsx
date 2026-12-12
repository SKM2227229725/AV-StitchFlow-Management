"use client";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";
import { useT } from "@/lib/i18n";

const NAV = [["/", "dashboard"], ["/orders", "orders"], ["/customers", "customers"], ["/inbox", "inbox"], ["/settings", "settings"]];

export default function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const path = usePathname(); const router = useRouter();
  const [ok, setOk] = useState(false); const [shop, setShop] = useState("");
  useEffect(() => { if (!getToken()) router.replace("/login"); else { setOk(true); api("/me/").then((m) => setShop(m.shop.name)).catch(() => {}); } }, [router]);
  if (!ok) return null;
  const active = (h: string) => (h === "/" ? path === "/" : path.startsWith(h));
  return (
    <div className="min-h-screen bg-slate-50">
      <header className="sticky top-0 z-10 border-b bg-white">
        <div className="mx-auto flex max-w-5xl flex-wrap items-center gap-x-4 gap-y-1 px-3 py-2">
          <b className="text-indigo-700">{shop || "AV StitchFlow"}</b>
          <nav className="flex flex-1 flex-wrap gap-1">
            {NAV.map(([h, k]) => <Link key={h} href={h} className={`rounded-lg px-3 py-2 text-sm ${active(h) ? "bg-indigo-50 font-semibold text-indigo-700" : "text-slate-600"}`}>{t(k)}</Link>)}
          </nav>
          <button className="text-sm text-slate-600" onClick={() => setLang(lang === "en" ? "hi" : "en")}>{lang === "en" ? "हिन्दी" : "English"}</button>
          <button className="text-sm text-slate-600" onClick={async () => { await api("/auth/logout/", { method: "POST" }).catch(() => {}); localStorage.removeItem("token"); router.replace("/login"); }}>{t("logout")}</button>
        </div>
      </header>
      <main className="mx-auto max-w-5xl p-3 sm:p-5">{children}</main>
    </div>
  );
}

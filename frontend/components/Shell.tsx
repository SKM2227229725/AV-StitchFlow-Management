
"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { api, getToken } from "@/lib/api";
import { useT } from "@/lib/i18n";

const NAV = [
  ["/", "dashboard"],
  ["/orders", "orders"],
  ["/customers", "customers"],
  ["/inbox", "inbox"],
  ["/contact", "contact"],
  ["/settings", "settings"],
];

export default function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const path = usePathname();
  const router = useRouter();

  const [ok, setOk] = useState(false);
  const [shop, setShop] = useState("");

  useEffect(() => {
    if (!getToken()) {
      router.replace("/login");
    } else {
      setOk(true);
      api("/me/")
        .then((m) => setShop(m.shop.name))
        .catch(() => {});
    }
  }, [router]);

  if (!ok) return null;

  const active = (h: string) =>
    h === "/" ? path === "/" : path.startsWith(h);

  return (
    <div className="flex min-h-screen flex-col bg-slate-50">

      {/* Navbar */}
      <header className="sticky top-0 z-40 border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3">
          <Link href="/" className="text-lg font-bold text-indigo-700">
            {shop || "AV StitchFlow"}
          </Link>

          <nav className="flex flex-1 flex-wrap gap-1">
            {NAV.map(([h, k]) => (
              <Link
                key={h}
                href={h}
                className={`rounded-lg px-3 py-2 text-sm transition ${
                  active(h)
                    ? "bg-indigo-50 font-semibold text-indigo-700"
                    : "text-slate-600 hover:bg-slate-100"
                }`}
              >
                {t(k)}
              </Link>
            ))}
          </nav>

          <button
            className="text-sm text-slate-600 hover:text-indigo-700"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
          >
            {lang === "en" ? "हिन्दी" : "English"}
          </button>

          <button
            className="text-sm text-slate-600 hover:text-red-600"
            onClick={async () => {
              await api("/auth/logout/", { method: "POST" }).catch(() => {});
              localStorage.removeItem("token");
              router.replace("/login");
            }}
          >
            {t("logout")}
          </button>
        </div>
      </header>

      {/* Main Content */}
      <main className="mx-auto w-full max-w-7xl flex-1 p-3 sm:p-5">
        {children}
      </main>

      {/* Dark Professional Footer */}
      <footer className="mt-auto border-t border-slate-800 bg-[#080d1c]">
        <div className="mx-auto grid max-w-7xl gap-8 px-5 py-10 sm:grid-cols-2 lg:grid-cols-3">

          {/* Brand Section */}
          <div>
            <Link
              href="/"
              className="text-xl font-bold tracking-tight text-white transition hover:text-indigo-400"
            >
              AV StitchFlow
            </Link>

            <p className="mt-3 max-w-sm text-sm leading-6 text-slate-400">
              Smart tailor shop management. Manage orders, customers
              and WhatsApp updates in one place.
            </p>
          </div>

          {/* Quick Links */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">
              Quick Links
            </h3>

            <div className="mt-4 flex flex-col items-start gap-3 text-sm text-slate-400">
              <Link href="/" className="transition hover:text-indigo-400">
                Dashboard
              </Link>

              <Link href="/orders" className="transition hover:text-indigo-400">
                Orders
              </Link>

              <Link href="/customers" className="transition hover:text-indigo-400">
                Customers
              </Link>

              <Link href="/contact" className="transition hover:text-indigo-400">
                Contact Us
              </Link>
            </div>
          </div>

          {/* Support */}
          <div>
            <h3 className="text-sm font-semibold uppercase tracking-wider text-white">
              Support
            </h3>

            <p className="mt-4 text-sm leading-6 text-slate-400">
              Need help with AV StitchFlow? We are here to help.
            </p>

            <Link
              href="/contact"
              className="mt-4 inline-flex items-center gap-2 rounded-lg bg-indigo-600 px-4 py-2.5 text-sm font-medium text-white transition hover:bg-indigo-700"
            >
              Contact Us
              <span aria-hidden="true">→</span>
            </Link>
          </div>
        </div>

        {/* Copyright */}
        <div className="border-t border-slate-800">
          <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-2 px-5 py-5 text-center text-xs text-slate-400 sm:flex-row">
            <p>
              © {new Date().getFullYear()} AV StitchFlow. All rights reserved.
            </p>

            <p>Made for smarter tailor shop management.</p>
          </div>
        </div>
      </footer>
    </div>
  );
}

"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { UserButton, useAuth } from "@clerk/nextjs";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

type NavItem = { href: string; labelKey: string; badge?: number };

function getBreadcrumb(path: string, t: (k: string) => string): string {
  if (path === "/") return t("dashboard");
  if (path === "/orders") return t("orders");
  if (path === "/orders/new") return `${t("orders")} / ${t("newOrder")}`;
  if (path.startsWith("/orders/")) return `${t("orders")} / #${path.split("/")[2]}`;
  if (path === "/customers") return t("customers");
  if (path === "/inbox") return t("inbox");
  if (path === "/contact") return t("contact");
  if (path === "/members") return "Members";
  if (path === "/settings") return t("settings");
  return "AV StitchFlow";
}

function formatRole(role: string): string {
  if (!role) return "";
  return role.charAt(0).toUpperCase() + role.slice(1).toLowerCase();
}

export default function Shell({ children }: { children: ReactNode }) {
  const { t, lang, setLang } = useT();
  const path = usePathname();
  const router = useRouter();
  const { isLoaded, isSignedIn } = useAuth();

  const [ok, setOk] = useState(false);
  const [shop, setShop] = useState("");
  const [role, setRole] = useState<string>("");
  const [attentionCount, setAttentionCount] = useState<number>(0);
  const [drawerOpen, setDrawerOpen] = useState(false);

  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      router.replace("/sign-in");
    } else {
      setOk(true);
      api<{ shop?: { name: string }; role?: string }>("/me/")
        .then((m) => {
          setShop(m.shop?.name || "");
          setRole(m.role || "");
        })
        .catch(() => {});
      api<{ needs_attention?: number }>("/dashboard/")
        .then((d) => setAttentionCount(d.needs_attention || 0))
        .catch(() => {});
    }
  }, [isLoaded, isSignedIn, router]);

  useEffect(() => {
    setDrawerOpen(false);
  }, [path]);

  useEffect(() => {
    if (!drawerOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setDrawerOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [drawerOpen]);

  if (!isLoaded || !ok) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 text-sm text-slate-500">
        Loading...
      </div>
    );
  }

  const isAdminOrOwner = role === "OWNER" || role === "ADMIN";

  const groups: { label: string; items: NavItem[] }[] = [
    {
      label: "Operations",
      items: [
        { href: "/", labelKey: "dashboard" },
        { href: "/orders", labelKey: "orders" },
        { href: "/customers", labelKey: "customers" },
      ],
    },
    {
      label: "Communication",
      items: [
        { href: "/inbox", labelKey: "inbox", badge: attentionCount > 0 ? attentionCount : undefined },
        { href: "/contact", labelKey: "contact" },
      ],
    },
    ...(isAdminOrOwner
      ? [
          {
            label: "Admin",
            items: [
              { href: "/members", labelKey: "members" },
              { href: "/settings", labelKey: "settings" },
            ],
          },
        ]
      : []),
  ];

  const isActive = (href: string) =>
    href === "/" ? path === "/" : path === href || path.startsWith(href + "/");

  const sidebarContent = (
    <div className="flex h-full flex-col justify-between bg-white border-r border-slate-200">
      <div>
        <div className="flex h-14 items-center gap-2.5 border-b border-slate-200 px-4">
          <div className="flex h-7 w-7 shrink-0 items-center justify-center rounded-md bg-indigo-600 text-xs font-semibold text-white">
            AV
          </div>
          <p className="truncate text-sm font-semibold text-slate-900">
            {shop || "AV StitchFlow"}
          </p>
        </div>

        <nav aria-label="Main navigation" className="p-3 space-y-5">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-2.5 mb-1.5 text-xs font-medium text-slate-500">
                {group.label}
              </p>
              <ul className="space-y-0.5">
                {group.items.map((item) => {
                  const active = isActive(item.href);
                  const label = item.labelKey === "members" ? "Members" : t(item.labelKey);
                  return (
                    <li key={item.href}>
                      <Link
                        href={item.href}
                        aria-current={active ? "page" : undefined}
                        className={`flex min-h-[40px] items-center justify-between rounded-md px-2.5 py-2 text-sm font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          active
                            ? "border-l-2 border-indigo-600 bg-indigo-50/70 text-indigo-700"
                            : "border-l-2 border-transparent text-slate-700 hover:bg-slate-50 hover:text-slate-900"
                        }`}
                      >
                        <span>{label}</span>
                        {item.badge !== undefined && (
                          <span className="inline-flex min-w-[20px] items-center justify-center rounded-full bg-amber-100 px-1.5 py-0.5 text-xs font-medium tabular-nums text-amber-800">
                            {item.badge}
                          </span>
                        )}
                      </Link>
                    </li>
                  );
                })}
              </ul>
            </div>
          ))}
        </nav>
      </div>

      <div className="border-t border-slate-200 px-4 py-3 flex items-center justify-between gap-2">
        <span className="truncate text-xs font-medium text-slate-700">
          {shop || "AV StitchFlow"}
        </span>
        {role && (
          <span className="shrink-0 text-xs text-slate-500">
            {formatRole(role)}
          </span>
        )}
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop sidebar (240px) */}
      <aside className="hidden lg:block lg:w-60 lg:shrink-0 lg:sticky lg:top-0 lg:h-screen">
        {sidebarContent}
      </aside>

      {/* Mobile drawer */}
      {drawerOpen && (
        <div
          className="fixed inset-0 z-50 flex lg:hidden"
          role="dialog"
          aria-modal="true"
          aria-label="Navigation menu"
        >
          <div
            className="fixed inset-0 bg-slate-900/40"
            onClick={() => setDrawerOpen(false)}
          />
          <div className="relative z-10 w-60 max-w-[80vw] h-full">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main content column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Sticky slim top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 sm:px-6 lg:px-8">
          <div className="flex items-center gap-2 min-w-0">
            <button
              type="button"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
              className="inline-flex h-11 w-11 -ml-2 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 lg:hidden focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path
                  fillRule="evenodd"
                  d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z"
                  clipRule="evenodd"
                />
              </svg>
            </button>
            <span className="truncate text-sm font-medium text-slate-700 lg:hidden">
              {shop || "AV StitchFlow"}
            </span>
            <span className="hidden lg:inline truncate text-sm font-medium text-slate-700">
              {getBreadcrumb(path, t)}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            {path !== "/orders/new" && (
              <>
                <Link
                  href="/orders/new"
                  className="hidden sm:inline-flex min-h-[36px] items-center justify-center rounded-lg bg-indigo-600 px-3 py-1.5 text-xs font-medium text-white transition-colors duration-150 hover:bg-indigo-700 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
                >
                  {t("newOrder")}
                </Link>
                <Link
                  href="/orders/new"
                  aria-label={t("newOrder")}
                  className="inline-flex sm:hidden h-9 w-9 items-center justify-center rounded-lg bg-indigo-600 text-white hover:bg-indigo-700"
                >
                  <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                    <path d="M10 3a1 1 0 011 1v5h5a1 1 0 110 2h-5v5a1 1 0 11-2 0v-5H4a1 1 0 110-2h5V4a1 1 0 011-1z" />
                  </svg>
                </Link>
              </>
            )}

            <Link
              href="/inbox"
              aria-label={t("inbox")}
              className="relative inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
            >
              <svg className="h-4 w-4" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
                <path d="M10 2a6 6 0 00-6 6v3.586l-.707.707A1 1 0 004 14h12a1 1 0 00.707-1.707L16 11.586V8a6 6 0 00-6-6zM10 18a3 3 0 01-3-3h6a3 3 0 01-3 3z" />
              </svg>
              {attentionCount > 0 && (
                <span className="absolute -top-0.5 -right-0.5 inline-flex h-4 min-w-[16px] items-center justify-center rounded-full bg-amber-500 px-1 text-[10px] font-semibold tabular-nums text-white">
                  {attentionCount}
                </span>
              )}
            </Link>

            <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
              <button
                type="button"
                onClick={() => setLang("en")}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                  lang === "en" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                EN
              </button>
              <button
                type="button"
                onClick={() => setLang("hi")}
                className={`rounded px-2 py-1 text-xs font-medium transition-colors duration-150 ${
                  lang === "hi" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600 hover:text-slate-900"
                }`}
              >
                हि
              </button>
            </div>

            <UserButton afterSignOutUrl="/sign-in" />
          </div>
        </header>

        <main className="mx-auto xl:mx-0 w-full max-w-6xl flex-1 px-4 py-6 sm:px-6 lg:px-8">
          {children}
        </main>

        <footer className="mx-auto xl:mx-0 w-full max-w-6xl px-4 pb-6 sm:px-6 lg:px-8">
          <p className="border-t border-slate-200 pt-4 text-xs text-slate-500">
            © 2026 AV StitchFlow ·{" "}
            <Link href="/contact" className="hover:text-slate-700 underline-offset-2 hover:underline">
              Contact
            </Link>
          </p>
        </footer>
      </div>
    </div>
  );
}

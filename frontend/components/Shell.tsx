"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { ReactNode, useEffect, useState } from "react";
import { UserButton, useAuth } from "@clerk/nextjs";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

type NavItem = { href: string; labelKey: string; badge?: number };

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
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold text-slate-900">
              {shop || "AV StitchFlow"}
            </p>
          </div>
        </div>

        <nav aria-label="Main navigation" className="p-3 space-y-5">
          {groups.map((group) => (
            <div key={group.label}>
              <p className="px-2.5 mb-1.5 text-xs font-medium text-slate-400">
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
                        className={`flex min-h-[40px] items-center justify-between rounded-md px-2.5 py-2 text-sm transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                          active
                            ? "border-l-2 border-indigo-600 bg-indigo-50/70 font-medium text-indigo-700"
                            : "border-l-2 border-transparent text-slate-600 hover:bg-slate-50 hover:text-slate-900"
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

      <div className="border-t border-slate-200 p-3 flex items-center justify-between gap-2">
        <button
          type="button"
          onClick={() => setLang(lang === "en" ? "hi" : "en")}
          className="min-h-[36px] rounded-md px-2.5 py-1.5 text-xs font-medium text-slate-600 hover:bg-slate-100 hover:text-slate-900 transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
        >
          {lang === "en" ? "हिन्दी" : "English"}
        </button>
        <UserButton afterSignOutUrl="/sign-in" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-slate-50 flex">
      {/* Desktop sidebar */}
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
          <div className="relative z-10 w-64 max-w-[80vw] h-full">
            {sidebarContent}
          </div>
        </div>
      )}

      {/* Main content column */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Mobile top bar */}
        <header className="sticky top-0 z-30 flex h-14 items-center justify-between border-b border-slate-200 bg-white px-4 lg:hidden">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            aria-label="Open menu"
            className="inline-flex h-11 w-11 -ml-2 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <svg className="h-5 w-5" viewBox="0 0 20 20" fill="currentColor" aria-hidden="true">
              <path
                fillRule="evenodd"
                d="M3 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1zm0 5a1 1 0 011-1h12a1 1 0 110 2H4a1 1 0 01-1-1z"
                clipRule="evenodd"
              />
            </svg>
          </button>
          <span className="truncate text-sm font-semibold text-slate-900">
            {shop || "AV StitchFlow"}
          </span>
          <UserButton afterSignOutUrl="/sign-in" />
        </header>

        <main className="mx-auto w-full max-w-6xl flex-1 p-4 sm:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}

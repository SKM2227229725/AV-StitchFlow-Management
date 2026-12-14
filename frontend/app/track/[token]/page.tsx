"use client";

import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { api, STATUSES } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { Card, EmptyState, Skeleton, StatusBadge } from "@/components/ui";

export default function Track() {
  const { token } = useParams<{ token: string }>();
  const { t, lang, setLang } = useT();
  const [d, setD] = useState<any>(null);
  const [bad, setBad] = useState(false);

  useEffect(() => {
    api(`/track/${encodeURIComponent(token)}/`, { auth: false })
      .then(setD)
      .catch(() => setBad(true));
  }, [token]);

  const currentIdx = d ? STATUSES.indexOf(d.status) : -1;

  return (
    <div className="min-h-screen bg-slate-50 px-4 py-6">
      <div className="mx-auto max-w-md space-y-4">
        <div className="flex items-center justify-between">
          <span className="text-sm font-semibold text-slate-900">
            {d?.shop_name || "AV StitchFlow"}
          </span>
          <div className="inline-flex rounded-md border border-slate-200 bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setLang("en")}
              className={`rounded px-2 py-1 text-xs font-medium ${
                lang === "en" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              EN
            </button>
            <button
              type="button"
              onClick={() => setLang("hi")}
              className={`rounded px-2 py-1 text-xs font-medium ${
                lang === "hi" ? "bg-white text-slate-900 shadow-sm" : "text-slate-600"
              }`}
            >
              हि
            </button>
          </div>
        </div>

        {bad ? (
          <EmptyState title={t("notFound")} />
        ) : !d ? (
          <Card className="p-5 space-y-3">
            <Skeleton className="h-6 w-32" />
            <Skeleton className="h-4 w-48" />
            <Skeleton className="h-24 w-full" />
          </Card>
        ) : (
          <>
            <Card className="p-5 space-y-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">{d.shop_name}</p>
                  <h1 className="text-xl font-semibold text-slate-900 tabular-nums">
                    {d.order_number}
                  </h1>
                </div>
                <StatusBadge status={d.status} label={t("s_" + d.status)} />
              </div>

              <div className="text-sm text-slate-600">
                {t("expected")}:{" "}
                <span className="font-medium text-slate-900 tabular-nums">
                  {d.expected_delivery || "—"}
                </span>
              </div>

              {d.latest_update && (
                <p className="text-xs text-slate-500">
                  {t("latest")}: {t("s_" + d.status)} ({new Date(d.latest_update.at).toLocaleString()})
                </p>
              )}

              {/* Progress timeline */}
              <ol className="pt-2 space-y-2 border-t border-slate-100">
                {STATUSES.map((s, idx) => {
                  const reached = idx <= currentIdx;
                  const active = idx === currentIdx;
                  return (
                    <li key={s} className="flex items-center gap-2.5 text-sm">
                      <span
                        aria-hidden="true"
                        className={`h-2.5 w-2.5 rounded-full ${
                          active
                            ? "bg-indigo-600 ring-4 ring-indigo-50"
                            : reached
                            ? "bg-emerald-500"
                            : "bg-slate-200"
                        }`}
                      />
                      <span className={reached ? "font-medium text-slate-900" : "text-slate-400"}>
                        {t("s_" + s)}
                      </span>
                    </li>
                  );
                })}
              </ol>
            </Card>

            <Card className="p-5">
              <h2 className="mb-2 text-sm font-semibold text-slate-900">{t("garment")}</h2>
              <div className="divide-y divide-slate-100">
                {d.items.map((i: any, k: number) => (
                  <p key={k} className="py-2 text-sm text-slate-700 first:pt-0 last:pb-0">
                    <span className="font-medium tabular-nums">{i.quantity} ×</span> {i.garment_type}{" "}
                    <span className="text-slate-500">
                      {[i.colour, i.design].filter(Boolean).join(" · ")}
                    </span>
                  </p>
                ))}
              </div>
            </Card>

            {d.shop_phone && (
              <p className="text-center text-xs text-slate-500">
                {d.shop_name}: <span className="tabular-nums">{d.shop_phone}</span>
              </p>
            )}
          </>
        )}
      </div>
    </div>
  );
}

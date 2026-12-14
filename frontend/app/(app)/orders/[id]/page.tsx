"use client";

import { useParams } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api, STATUSES } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  Button,
  Card,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
} from "@/components/ui";

export default function OrderPage() {
  const { id } = useParams<{ id: string }>();
  const { t } = useT();
  const [o, setO] = useState<any>(null);
  const [err, setErr] = useState("");
  const [link, setLink] = useState("");
  const [copied, setCopied] = useState(false);

  const load = useCallback(() => {
    setErr("");
    return api(`/orders/${id}/`)
      .then(setO)
      .catch((e) => setErr(e.message || "Failed to load order"));
  }, [id]);

  useEffect(() => {
    load();
    setLink(sessionStorage.getItem("track:" + id) || "");
  }, [id, load]);

  if (err && !o) {
    return <ErrorState message={err} onRetry={load} />;
  }

  if (!o) {
    return (
      <div className="space-y-4">
        <Skeleton className="h-8 w-48" />
        <Skeleton className="h-20 w-full" />
        <Skeleton className="h-48 w-full" />
      </div>
    );
  }

  const act = (fn: () => Promise<any>) => fn().then(load).catch((e) => setErr(e.message));
  const currentIdx = STATUSES.indexOf(o.status);

  return (
    <div className="space-y-6">
      <PageHeader
        title={o.number}
        subtitle={`${t("expected")}: ${o.expected_delivery || "—"}`}
        action={<StatusBadge status={o.status} label={t("s_" + o.status)} />}
      />

      {err && <ErrorState message={err} onRetry={load} />}

      {/* 5-step status stepper */}
      <Card className="p-4">
        <h2 className="mb-3 text-sm font-semibold text-slate-900">{t("status")}</h2>
        <div className="flex flex-wrap gap-2">
          {STATUSES.map((s, idx) => {
            const active = s === o.status;
            const done = idx < currentIdx;
            return (
              <Button
                key={s}
                size="sm"
                variant={active ? "primary" : "secondary"}
                disabled={active}
                onClick={() => act(() => api(`/orders/${id}/set_status/`, { body: { status: s } }))}
                className={done ? "border-emerald-200 bg-emerald-50 text-emerald-800" : ""}
              >
                <span className="tabular-nums text-xs opacity-70">{idx + 1}.</span> {t("s_" + s)}
              </Button>
            );
          })}
        </div>
      </Card>

      {/* Two-column layout */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">{t("garment")}</h2>
            <div className="divide-y divide-slate-100">
              {o.items.map((i: any) => (
                <div key={i.id} className="py-3 first:pt-0 last:pb-0 text-sm">
                  <div className="font-medium text-slate-900">
                    <span className="tabular-nums">{i.quantity} ×</span> {i.garment_type}
                    {[i.colour, i.design].filter(Boolean).length > 0 && (
                      <span className="ml-2 font-normal text-slate-500">
                        {[i.colour, i.design].filter(Boolean).join(" · ")}
                      </span>
                    )}
                  </div>
                  {i.measurements && (
                    <p className="mt-1 whitespace-pre-line text-slate-600">{i.measurements}</p>
                  )}
                  {i.instructions && <p className="mt-1 text-slate-600">{i.instructions}</p>}
                  {i.photo && (
                    <a href={i.photo} target="_blank" rel="noreferrer" className="mt-2 inline-block">
                      <img
                        src={i.photo}
                        alt={i.garment_type}
                        className="h-24 w-24 rounded-lg border border-slate-200 object-cover"
                      />
                    </a>
                  )}
                </div>
              ))}
            </div>
          </Card>

          <Card className="p-5">
            <h2 className="mb-3 text-sm font-semibold text-slate-900">{t("history")}</h2>
            <div className="divide-y divide-slate-100">
              {o.history.map((h: any, i: number) => (
                <div key={i} className="flex items-center justify-between py-2 text-sm">
                  <span className="text-slate-700">{t("s_" + h.status)}</span>
                  <span className="text-xs text-slate-500 tabular-nums">
                    {new Date(h.at).toLocaleString()}
                  </span>
                </div>
              ))}
            </div>
          </Card>
        </div>

        <div className="space-y-6">
          <Card className="p-5 space-y-1">
            <h2 className="text-sm font-semibold text-slate-900">{t("customers")}</h2>
            <p className="text-sm font-medium text-slate-900 pt-1">{o.customer?.name}</p>
            <p className="text-sm text-slate-500 tabular-nums">{o.customer?.mobile}</p>
            {o.customer?.address && (
              <p className="text-xs text-slate-500">{o.customer.address}</p>
            )}
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">{t("trackLink")}</h2>
            {link && (
              <div className="flex gap-2">
                <input
                  readOnly
                  className="w-full rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs text-slate-700"
                  value={link}
                />
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(link);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 1500);
                  }}
                >
                  {copied ? "Copied" : t("copy")}
                </Button>
              </div>
            )}
            <Button
              size="sm"
              variant="secondary"
              onClick={() =>
                act(async () => {
                  const r = await api(`/orders/${id}/regenerate_tracking/`, { method: "POST" });
                  sessionStorage.setItem("track:" + id, r.tracking_url);
                  setLink(r.tracking_url);
                })
              }
            >
              {t("newLink")}
            </Button>
          </Card>

          <Card className="p-5 space-y-3">
            <h2 className="text-sm font-semibold text-slate-900">{t("messages")}</h2>
            {o.notifications.length === 0 ? (
              <p className="text-sm text-slate-500">{t("noData")}</p>
            ) : (
              <div className="divide-y divide-slate-100">
                {o.notifications.map((n: any) => (
                  <div key={n.id} className="flex items-center justify-between gap-2 py-2.5 text-sm">
                    <div className="min-w-0">
                      <div className="font-medium text-slate-800">{n.kind}</div>
                      <div
                        className={`text-xs ${
                          n.status === "FAILED" ? "text-red-600" : "text-emerald-700"
                        }`}
                      >
                        {n.status}
                        {n.error && <span className="ml-1 text-slate-500">· {n.error}</span>}
                      </div>
                    </div>
                    {n.status === "FAILED" && (
                      <Button
                        size="sm"
                        variant="secondary"
                        onClick={() =>
                          act(() => api(`/orders/${id}/notifications/${n.id}/retry/`, { method: "POST" }))
                        }
                      >
                        {t("retry")}
                      </Button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </Card>
        </div>
      </div>
    </div>
  );
}

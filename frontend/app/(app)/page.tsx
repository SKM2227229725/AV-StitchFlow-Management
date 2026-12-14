"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  Button,
  Card,
  Column,
  EmptyState,
  ErrorState,
  PageHeader,
  Skeleton,
  StatusBadge,
  Table,
} from "@/components/ui";

function formatDate(d?: string): string {
  if (!d) return "—";
  const dt = new Date(d + "T00:00:00");
  if (Number.isNaN(dt.getTime())) return d;
  return dt.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

function DueMarker({ dueDate, status }: { dueDate?: string; status: string }) {
  if (!dueDate || status === "READY" || status === "DELIVERED") return null;
  const today = new Date().toISOString().slice(0, 10);
  if (dueDate < today) {
    return (
      <span className="ml-2 inline-flex items-center rounded bg-red-50 px-1.5 py-0.5 text-[11px] font-medium text-red-700 border border-red-200">
        Overdue
      </span>
    );
  }
  if (dueDate === today) {
    return (
      <span className="ml-2 inline-flex items-center rounded bg-amber-50 px-1.5 py-0.5 text-[11px] font-medium text-amber-800 border border-amber-200">
        Due today
      </span>
    );
  }
  return null;
}

export default function Dashboard() {
  const { t } = useT();
  const router = useRouter();
  const [d, setD] = useState<any>(null);
  const [err, setErr] = useState("");
  const [loading, setLoading] = useState(true);

  const load = useCallback(() => {
    setLoading(true);
    setErr("");
    api("/dashboard/")
      .then(setD)
      .catch((e) => setErr(e.message || "Failed to load dashboard"))
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  if (loading) {
    return (
      <div className="space-y-6">
        <PageHeader title={t("dashboard")} />
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
          {[1, 2, 3, 4, 5].map((i) => (
            <Card key={i} className="p-4 space-y-2">
              <Skeleton className="h-7 w-12" />
              <Skeleton className="h-3.5 w-20" />
            </Card>
          ))}
        </div>
        <Card className="p-4 space-y-3">
          <Skeleton className="h-5 w-32" />
          <Skeleton className="h-10 w-full" />
          <Skeleton className="h-10 w-full" />
        </Card>
      </div>
    );
  }

  if (err) {
    return (
      <div className="space-y-4">
        <PageHeader title={t("dashboard")} />
        <ErrorState message={err} onRetry={load} />
      </div>
    );
  }

  const statCards: { key: string; value: number; href: string }[] = [
    { key: "total", value: d.total, href: "/orders" },
    { key: "new", value: d.new, href: "/orders?status=RECEIVED" },
    { key: "inProgress", value: d.in_progress, href: "/orders?status=STITCHING" },
    { key: "ready", value: d.ready, href: "/orders?status=READY" },
    { key: "delivered", value: d.delivered, href: "/orders?status=DELIVERED" },
  ];

  const columns: Column<any>[] = [
    {
      key: "number",
      header: "Order",
      render: (o) => (
        <span className="font-medium text-slate-900 tabular-nums">
          {o.number}
          <DueMarker dueDate={o.expected_delivery} status={o.status} />
        </span>
      ),
    },
    {
      key: "customer",
      header: "Customer",
      render: (o) => <span>{o.customer?.name}</span>,
    },
    {
      key: "due",
      header: "Due date",
      render: (o) => (
        <span className="text-slate-500 tabular-nums">{formatDate(o.expected_delivery)}</span>
      ),
    },
    {
      key: "status",
      header: "Status",
      className: "text-right",
      render: (o) => <StatusBadge status={o.status} label={t("s_" + o.status)} />,
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("dashboard")}
        action={
          <Link href="/orders/new">
            <Button>{t("newOrder")}</Button>
          </Link>
        }
      />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-5">
        {statCards.map((c) => (
          <Link
            key={c.key}
            href={c.href}
            className="rounded-lg border border-slate-200 bg-white p-4 transition-colors duration-150 hover:border-slate-300 hover:bg-slate-50/60 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500"
          >
            <div className="text-[28px] leading-tight font-semibold tabular-nums text-slate-900">
              {c.value}
            </div>
            <div className="mt-1 text-[13px] text-slate-500">{t(c.key)}</div>
          </Link>
        ))}
      </div>

      {d.needs_attention > 0 && (
        <Link
          href="/inbox"
          className="flex items-center justify-between rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900 transition-colors duration-150 hover:bg-amber-100/70"
        >
          <span>
            {t("attention")}: <strong className="tabular-nums">{d.needs_attention}</strong>
          </span>
          <span className="text-xs font-medium text-amber-800">Open inbox →</span>
        </Link>
      )}

      <div className="space-y-2.5">
        <div className="flex items-center justify-between">
          <h2 className="text-base font-semibold text-slate-900">{t("recent")}</h2>
          <Link
            href="/orders"
            className="text-xs font-medium text-indigo-600 hover:text-indigo-700"
          >
            View all →
          </Link>
        </div>

        {d.recent.length === 0 ? (
          <EmptyState
            title={t("noData")}
            action={
              <Link href="/orders/new">
                <Button size="sm">{t("newOrder")}</Button>
              </Link>
            }
          />
        ) : (
          <Table
            columns={columns}
            data={d.recent}
            keyExtractor={(o) => o.id}
            onRowClick={(o) => router.push(`/orders/${o.id}`)}
          />
        )}
      </div>
    </div>
  );
}

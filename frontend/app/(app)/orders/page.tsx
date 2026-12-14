"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useCallback, useEffect, useState } from "react";
import { api, STATUSES } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  Button,
  Column,
  EmptyState,
  ErrorState,
  Input,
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

function OrdersContent() {
  const { t } = useT();
  const router = useRouter();
  const searchParams = useSearchParams();
  const initialStatus = searchParams.get("status") || "";

  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [st, setSt] = useState(initialStatus);

  const load = useCallback(() => {
    setErr("");
    return api(`/orders/?q=${encodeURIComponent(q)}&status=${st}`)
      .then(setRows)
      .catch((e) => {
        setErr(e.message || "Failed to load orders");
        setRows([]);
      });
  }, [q, st]);

  useEffect(() => {
    const h = setTimeout(load, 250);
    return () => clearTimeout(h);
  }, [load]);

  const columns: Column<any>[] = [
    {
      key: "number",
      header: "Order",
      render: (o) => <span className="font-medium text-slate-900 tabular-nums">{o.number}</span>,
    },
    {
      key: "customer",
      header: "Customer",
      render: (o) => (
        <div>
          <div className="font-medium text-slate-900">{o.customer?.name}</div>
          {o.customer?.mobile && (
            <div className="text-xs text-slate-500 tabular-nums">{o.customer.mobile}</div>
          )}
        </div>
      ),
    },
    {
      key: "due",
      header: "Due",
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

  const chips = ["", ...STATUSES];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("orders")}
        subtitle="Track and manage all customer stitching orders."
        action={
          <Link href="/orders/new">
            <Button>{t("newOrder")}</Button>
          </Link>
        }
      />

      <div className="space-y-3">
        <Input
          placeholder={t("search")}
          value={q}
          onChange={(e) => setQ(e.target.value)}
          aria-label={t("search")}
        />
        <div className="flex flex-wrap gap-1.5">
          {chips.map((s) => {
            const active = st === s;
            return (
              <button
                key={s || "ALL"}
                type="button"
                onClick={() => setSt(s)}
                className={`min-h-[34px] rounded-full px-3 py-1 text-xs font-medium transition-colors duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-indigo-500 ${
                  active
                    ? "bg-indigo-600 text-white"
                    : "border border-slate-200 bg-white text-slate-700 hover:bg-slate-50"
                }`}
              >
                {s ? t("s_" + s) : "All"}
              </button>
            );
          })}
        </div>
      </div>

      {err && <ErrorState message={err} onRetry={load} />}

      {rows === null ? (
        <div className="space-y-2">
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
          <Skeleton className="h-12 w-full" />
        </div>
      ) : rows.length === 0 ? (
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
          data={rows}
          keyExtractor={(o) => o.id}
          onRowClick={(o) => router.push(`/orders/${o.id}`)}
        />
      )}
    </div>
  );
}

export default function Orders() {
  return (
    <Suspense fallback={<Skeleton className="h-40 w-full" />}>
      <OrdersContent />
    </Suspense>
  );
}

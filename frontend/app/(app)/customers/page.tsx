"use client";

import { useCallback, useEffect, useState } from "react";
import { api, isValidMobile } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  Avatar,
  Button,
  Column,
  EmptyState,
  ErrorState,
  Input,
  Modal,
  PageHeader,
  Skeleton,
  Table,
} from "@/components/ui";

export default function Customers() {
  const { t } = useT();
  const [rows, setRows] = useState<any[] | null>(null);
  const [err, setErr] = useState("");
  const [q, setQ] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [f, setF] = useState({ name: "", mobile: "+91", address: "" });
  const [msg, setMsg] = useState("");

  const load = useCallback(() => {
    setErr("");
    return api(`/customers/?q=${encodeURIComponent(q)}`)
      .then(setRows)
      .catch((e) => {
        setErr(e.message || "Failed to load customers");
        setRows([]);
      });
  }, [q]);

  useEffect(() => {
    const h = setTimeout(load, 250);
    return () => clearTimeout(h);
  }, [load]);

  async function add(e: React.FormEvent) {
    e.preventDefault();
    setMsg("");
    if (!f.name.trim() || !isValidMobile(f.mobile)) {
      return setMsg(t("mobile"));
    }
    setSaving(true);
    try {
      await api("/customers/", { body: f });
      setF({ name: "", mobile: "+91", address: "" });
      setModalOpen(false);
      load();
    } catch (err: any) {
      setMsg(err.message);
    } finally {
      setSaving(false);
    }
  }

  const columns: Column<any>[] = [
    {
      key: "name",
      header: t("name"),
      render: (c) => (
        <div className="flex items-center gap-3">
          <Avatar name={c.name} />
          <div className="min-w-0">
            <div className="font-medium text-slate-900 truncate">{c.name}</div>
            {c.address && <div className="text-xs text-slate-500 truncate">{c.address}</div>}
          </div>
        </div>
      ),
    },
    {
      key: "mobile",
      header: t("mobile"),
      render: (c) => <span className="text-slate-700 tabular-nums">{c.mobile}</span>,
    },
    {
      key: "orders",
      header: t("orders"),
      className: "text-right",
      render: (c) => {
        const count = Number(c.orders_count || 0);
        return (
          <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium tabular-nums text-slate-700">
            {count} {count === 1 ? "order" : "orders"}
          </span>
        );
      },
    },
  ];

  return (
    <div className="space-y-5">
      <PageHeader
        title={t("customers")}
        subtitle="Manage customer profiles and contact numbers."
        action={<Button onClick={() => setModalOpen(true)}>Add customer</Button>}
      />

      <Input
        placeholder={t("search")}
        value={q}
        onChange={(e) => setQ(e.target.value)}
        aria-label={t("search")}
      />

      {err && <ErrorState message={err} onRetry={load} />}

      {rows === null ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : rows.length === 0 ? (
        <EmptyState
          title={t("noData")}
          action={
            <Button size="sm" onClick={() => setModalOpen(true)}>
              Add customer
            </Button>
          }
        />
      ) : (
        <Table columns={columns} data={rows} keyExtractor={(c) => c.id} />
      )}

      <Modal open={modalOpen} onClose={() => setModalOpen(false)} title="Add customer">
        <form onSubmit={add} className="space-y-4">
          <Input
            label={t("name")}
            required
            value={f.name}
            onChange={(e) => setF({ ...f, name: e.target.value })}
          />
          <Input
            label={t("mobile")}
            inputMode="tel"
            required
            value={f.mobile}
            onChange={(e) => setF({ ...f, mobile: e.target.value })}
          />
          <Input
            label={t("address")}
            value={f.address}
            onChange={(e) => setF({ ...f, address: e.target.value })}
          />
          {msg && <p className="text-xs text-red-600">{msg}</p>}
          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setModalOpen(false)}>
              Cancel
            </Button>
            <Button type="submit" loading={saving}>
              {t("add")}
            </Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}

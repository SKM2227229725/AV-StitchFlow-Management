"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, isValidMobile } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { Button, Card, Input, PageHeader, Textarea } from "@/components/ui";

const TYPES = ["Shirt", "Pant", "Suit", "Blazer", "Kurta", "Blouse", "Salwar", "Lehenga", "Dress", "Alteration"];
type Item = {
  garment_type: string;
  quantity: number;
  colour: string;
  design: string;
  measurements: string;
  instructions: string;
  photo?: File;
  previewUrl?: string;
};
const blank = (): Item => ({
  garment_type: "Shirt",
  quantity: 1,
  colour: "",
  design: "",
  measurements: "",
  instructions: "",
});

export default function NewOrder() {
  const { t } = useT();
  const router = useRouter();
  const [name, setName] = useState("");
  const [mobile, setMobile] = useState("+91");
  const [address, setAddress] = useState("");
  const [date, setDate] = useState("");
  const [items, setItems] = useState<Item[]>([blank()]);
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);

  const upd = (i: number, p: Partial<Item>) =>
    setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function lookup() {
    if (!isValidMobile(mobile)) return;
    const r = await api(`/customers/?q=${encodeURIComponent(mobile.replace(/\D/g, ""))}`).catch(() => []);
    if (r[0]) {
      setName(r[0].name);
      if (r[0].address) setAddress(r[0].address);
    }
  }

  async function submit() {
    setErr("");
    if (!name.trim()) return setErr(t("name"));
    if (!isValidMobile(mobile)) return setErr(t("mobile") + " (+91…)");
    if (!date) return setErr(t("delivery"));
    setBusy(true);
    try {
      const o = await api("/orders/", {
        body: {
          customer_name: name,
          mobile,
          address,
          expected_delivery: date,
          items: items.map(({ photo, previewUrl, ...rest }) => rest),
        },
      });
      for (let i = 0; i < items.length; i++) {
        const p = items[i].photo;
        if (p) {
          const f = new FormData();
          f.append("photo", p);
          await api(`/orders/${o.id}/items/${o.items[i].id}/photo/`, { form: f }).catch(() => {});
        }
      }
      sessionStorage.setItem("track:" + o.id, o.tracking_url);
      router.replace(`/orders/${o.id}`);
    } catch (e: any) {
      setErr(e.message);
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6 pb-20">
      <PageHeader
        title={t("newOrder")}
        subtitle="Enter customer details and add one or more garments."
      />

      <Card className="p-5 space-y-4">
        <h2 className="text-sm font-semibold text-slate-900">Customer</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          <Input
            label={t("mobile")}
            inputMode="tel"
            value={mobile}
            onChange={(e) => setMobile(e.target.value)}
            onBlur={lookup}
          />
          <Input
            label={t("name")}
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
          <Input
            label={t("delivery")}
            type="date"
            value={date}
            min={new Date().toISOString().slice(0, 10)}
            onChange={(e) => setDate(e.target.value)}
          />
          <Input
            label={t("address")}
            value={address}
            onChange={(e) => setAddress(e.target.value)}
          />
        </div>
      </Card>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-900">Garments</h2>
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={() => setItems([...items, blank()])}
          >
            {t("addGarment")}
          </Button>
        </div>

        {items.map((it, i) => (
          <Card key={i} className="p-5 space-y-4">
            <div className="flex items-center justify-between">
              <span className="text-xs font-medium text-slate-500">Item {i + 1}</span>
              {items.length > 1 && (
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setItems(items.filter((_, j) => j !== i))}
                  className="text-red-600 hover:text-red-700 hover:bg-red-50"
                >
                  Remove
                </Button>
              )}
            </div>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="sm:col-span-2">
                <Input
                  label={t("garment")}
                  list="types"
                  value={it.garment_type}
                  onChange={(e) => upd(i, { garment_type: e.target.value })}
                />
              </div>
              <Input
                label={t("qty")}
                type="number"
                min={1}
                value={it.quantity}
                onChange={(e) => upd(i, { quantity: Math.max(1, +e.target.value || 1) })}
              />
            </div>

            <details className="group">
              <summary className="cursor-pointer text-sm font-medium text-indigo-600 hover:text-indigo-700">
                {t("more")}
              </summary>
              <div className="mt-4 grid gap-4 sm:grid-cols-2">
                <Input
                  label={t("colour")}
                  value={it.colour}
                  onChange={(e) => upd(i, { colour: e.target.value })}
                />
                <Input
                  label={t("design")}
                  value={it.design}
                  onChange={(e) => upd(i, { design: e.target.value })}
                />
                <div className="sm:col-span-2">
                  <Textarea
                    label={t("measurements")}
                    rows={2}
                    value={it.measurements}
                    onChange={(e) => upd(i, { measurements: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <Textarea
                    label={t("instructions")}
                    rows={2}
                    value={it.instructions}
                    onChange={(e) => upd(i, { instructions: e.target.value })}
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="mb-1 block text-sm font-medium text-slate-700">{t("photo")}</label>
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    className="block w-full text-sm text-slate-600 file:mr-3 file:rounded-lg file:border file:border-slate-200 file:bg-white file:px-3 file:py-1.5 file:text-xs file:font-medium file:text-slate-700 hover:file:bg-slate-50"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      upd(i, {
                        photo: file,
                        previewUrl: file ? URL.createObjectURL(file) : undefined,
                      });
                    }}
                  />
                  {it.previewUrl && (
                    <img
                      src={it.previewUrl}
                      alt="Garment preview"
                      className="mt-2 h-24 w-24 rounded-lg border border-slate-200 object-cover"
                    />
                  )}
                </div>
              </div>
            </details>
          </Card>
        ))}
      </div>

      <datalist id="types">
        {TYPES.map((x) => (
          <option key={x} value={x} />
        ))}
      </datalist>

      {err && <p className="text-sm text-red-600">{err}</p>}

      {/* Sticky save bar */}
      <div className="sticky bottom-0 z-20 -mx-4 border-t border-slate-200 bg-white/95 px-4 py-3 backdrop-blur-sm sm:mx-0 sm:rounded-lg sm:border sm:px-5 flex items-center justify-end gap-3">
        <Button type="button" variant="secondary" onClick={() => router.back()}>
          Cancel
        </Button>
        <Button type="button" loading={busy} onClick={submit}>
          {t("save")}
        </Button>
      </div>
    </div>
  );
}

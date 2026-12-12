"use client";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { api, isValidMobile } from "@/lib/api";
import { useT } from "@/lib/i18n";

const TYPES = ["Shirt", "Pant", "Suit", "Blazer", "Kurta", "Blouse", "Salwar", "Lehenga", "Dress", "Alteration"];
type Item = { garment_type: string; quantity: number; colour: string; design: string; measurements: string; instructions: string; photo?: File };
const blank = (): Item => ({ garment_type: "Shirt", quantity: 1, colour: "", design: "", measurements: "", instructions: "" });

export default function NewOrder() {
  const { t } = useT(); const router = useRouter();
  const [name, setName] = useState(""); const [mobile, setMobile] = useState("+91"); const [address, setAddress] = useState("");
  const [date, setDate] = useState(""); const [items, setItems] = useState<Item[]>([blank()]); const [err, setErr] = useState(""); const [busy, setBusy] = useState(false);
  const upd = (i: number, p: Partial<Item>) => setItems(items.map((x, j) => (j === i ? { ...x, ...p } : x)));

  async function lookup() {
    if (!isValidMobile(mobile)) return;
    const r = await api(`/customers/?q=${encodeURIComponent(mobile.replace(/\D/g, ""))}`).catch(() => []);
    if (r[0]) { setName(r[0].name); if (r[0].address) setAddress(r[0].address); }
  }
  async function submit() {
    setErr("");
    if (!name.trim()) return setErr(t("name"));
    if (!isValidMobile(mobile)) return setErr(t("mobile") + " (+91…)");
    if (!date) return setErr(t("delivery"));
    setBusy(true);
    try {
      const o = await api("/orders/", { body: { customer_name: name, mobile, address, expected_delivery: date,
        items: items.map(({ photo, ...rest }) => rest) } });
      for (let i = 0; i < items.length; i++) { const p = items[i].photo; if (p) { const f = new FormData(); f.append("photo", p); await api(`/orders/${o.id}/items/${o.items[i].id}/photo/`, { form: f }).catch(() => {}); } }
      sessionStorage.setItem("track:" + o.id, o.tracking_url);
      router.replace(`/orders/${o.id}`);
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <div className="space-y-4">
      <h1 className="text-lg font-bold">{t("newOrder")}</h1>
      <div className="card grid gap-3 sm:grid-cols-2">
        <div><label className="lbl">{t("mobile")}</label><input className="input" inputMode="tel" value={mobile} onChange={(e) => setMobile(e.target.value)} onBlur={lookup} /></div>
        <div><label className="lbl">{t("name")}</label><input className="input" value={name} onChange={(e) => setName(e.target.value)} /></div>
        <div><label className="lbl">{t("delivery")}</label><input className="input" type="date" value={date} min={new Date().toISOString().slice(0, 10)} onChange={(e) => setDate(e.target.value)} /></div>
        <div><label className="lbl">{t("address")}</label><input className="input" value={address} onChange={(e) => setAddress(e.target.value)} /></div>
      </div>
      {items.map((it, i) => (
        <div key={i} className="card space-y-3">
          <div className="grid grid-cols-3 gap-3">
            <div className="col-span-2"><label className="lbl">{t("garment")}</label><input className="input" list="types" value={it.garment_type} onChange={(e) => upd(i, { garment_type: e.target.value })} /></div>
            <div><label className="lbl">{t("qty")}</label><input className="input" type="number" min={1} value={it.quantity} onChange={(e) => upd(i, { quantity: Math.max(1, +e.target.value || 1) })} /></div>
          </div>
          <details><summary className="cursor-pointer text-sm text-indigo-700">{t("more")}</summary>
            <div className="mt-3 grid gap-3 sm:grid-cols-2">
              <div><label className="lbl">{t("colour")}</label><input className="input" value={it.colour} onChange={(e) => upd(i, { colour: e.target.value })} /></div>
              <div><label className="lbl">{t("design")}</label><input className="input" value={it.design} onChange={(e) => upd(i, { design: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="lbl">{t("measurements")}</label><textarea className="input" rows={2} value={it.measurements} onChange={(e) => upd(i, { measurements: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="lbl">{t("instructions")}</label><textarea className="input" rows={2} value={it.instructions} onChange={(e) => upd(i, { instructions: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="lbl">{t("photo")}</label><input type="file" accept="image/*" capture="environment" onChange={(e) => upd(i, { photo: e.target.files?.[0] })} /></div>
            </div></details>
          {items.length > 1 && <button className="text-sm text-red-600" onClick={() => setItems(items.filter((_, j) => j !== i))}>✕</button>}
        </div>))}
      <datalist id="types">{TYPES.map((x) => <option key={x} value={x} />)}</datalist>
      <button className="btn-2" onClick={() => setItems([...items, blank()])}>{t("addGarment")}</button>
      {err && <p className="text-red-600">{err}</p>}
      <div><button className="btn w-full sm:w-auto" disabled={busy} onClick={submit}>{t("save")}</button></div>
    </div>
  );
}

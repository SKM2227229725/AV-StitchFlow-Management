"use client";

import { QRCodeSVG } from "qrcode.react";
import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import {
  Button,
  Card,
  ConfirmDialog,
  PageHeader,
  SegmentedControl,
  StatusBadge,
} from "@/components/ui";

export default function Settings() {
  const { t, lang, setLang } = useT();
  const [s, setS] = useState<any>(null);
  const [err, setErr] = useState("");
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  const poll = useCallback(
    () =>
      api("/whatsapp/status/")
        .then((r) => {
          setS(r);
          setErr("");
        })
        .catch((e) => setErr(e.message)),
    []
  );

  useEffect(() => {
    poll();
    const h = setInterval(poll, 3000);
    return () => clearInterval(h);
  }, [poll]);

  const call = (p: string, body?: object) =>
    api(p, { method: "POST", body: body ?? {} })
      .then(poll)
      .catch((e) => setErr(e.message));

  const on = s?.status === "connected";

  return (
    <div className="space-y-6">
      <PageHeader
        title={t("settings")}
        subtitle="Manage WhatsApp connection and language preferences."
      />

      <Card className="p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900">WhatsApp</h2>
          <StatusBadge
            status={on ? "CONNECTED" : "DISCONNECTED"}
            label={
              on
                ? `${t("connected")} · +${s.phone}`
                : `${t("disconnected")}${s?.status === "unavailable" ? " (connector offline)" : ""}`
            }
          />
        </div>

        {s?.qr && (
          <div className="flex flex-col sm:flex-row gap-5 items-start pt-2">
            <div className="inline-block rounded-lg border border-slate-200 bg-white p-3">
              <QRCodeSVG value={s.qr} size={200} />
            </div>
            <div className="space-y-2 text-sm text-slate-600">
              <p className="font-medium text-slate-900">Link a device</p>
              <ol className="list-decimal list-inside space-y-1 text-xs text-slate-600">
                <li>Open WhatsApp on your phone.</li>
                <li>Go to Settings → Linked Devices → Link a Device.</li>
                <li>Scan the QR code shown here.</li>
              </ol>
            </div>
          </div>
        )}

        {(s?.qr || s?.status === "connecting") && (
          <p className="text-sm text-slate-600">{t("qrHelp")}</p>
        )}

        <div className="flex flex-wrap gap-2">
          {!on && (
            <Button onClick={() => call("/whatsapp/connect/")}>
              {t("connect")}
            </Button>
          )}
          <Button
            variant="secondary"
            onClick={() => call("/whatsapp/connect/", { force: true })}
          >
            {t("reconnect")}
          </Button>
          {(on || s?.qr) && (
            <Button
              variant="secondary"
              onClick={() => setConfirmDisconnect(true)}
            >
              {t("disconnect")}
            </Button>
          )}
        </div>

        {err && <p className="text-sm text-red-600">{err}</p>}

        <div className="rounded-lg border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-xs text-amber-900">
          {t("warn")}
        </div>
      </Card>

      <Card className="p-5 flex items-center justify-between gap-4">
        <div>
          <h2 className="text-sm font-semibold text-slate-900">{t("language")}</h2>
          <p className="text-xs text-slate-500">Choose your preferred interface language.</p>
        </div>
        <SegmentedControl
          value={lang}
          onChange={setLang}
          options={[
            { value: "en", label: "English" },
            { value: "hi", label: "हिन्दी" },
          ]}
        />
      </Card>

      <ConfirmDialog
        open={confirmDisconnect}
        onClose={() => setConfirmDisconnect(false)}
        onConfirm={() => {
          setConfirmDisconnect(false);
          call("/whatsapp/disconnect/");
        }}
        title={t("disconnect")}
        message="Are you sure you want to disconnect WhatsApp for this workspace?"
        confirmLabel={t("disconnect")}
        danger
      />
    </div>
  );
}

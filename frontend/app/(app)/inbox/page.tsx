"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";
import { Avatar, Button, Card, EmptyState, ErrorState, PageHeader } from "@/components/ui";

function renderMessage(body: string, shortenTracking = false) {
  const urlRegex = /https?:\/\/[^\s<>"']+/g;
  const parts = body.split(urlRegex);
  const urls = body.match(urlRegex) || [];

  return parts.flatMap((part, index) => {
    const elements: React.ReactNode[] = [];
    if (part) elements.push(<span key={`text-${index}`}>{part}</span>);

    if (urls[index]) {
      const match = urls[index].match(/^(.*?)([.,!?;:)]*)$/);
      const url = match?.[1] || urls[index];
      const punctuation = match?.[2] || "";
      const isTrack = shortenTracking && url.includes("/track/");

      elements.push(
        <a
          key={`link-${index}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-indigo-600 underline hover:text-indigo-700"
        >
          {isTrack ? "Open tracking page" : url}
        </a>
      );
      if (punctuation) elements.push(<span key={`punctuation-${index}`}>{punctuation}</span>);
    }
    return elements;
  });
}

function formatPhone(raw?: string): string {
  if (!raw) return "";
  const digits = raw.replace(/\D/g, "");
  if (!digits) return raw;
  if (digits.length === 12 && digits.startsWith("91")) {
    return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`;
  }
  if (digits.length === 10) {
    return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`;
  }
  return `+${digits}`;
}

function getConvLabel(c: any): string {
  const name = (c?.customer_name || c?.customer?.name || "").trim();
  return name || formatPhone(c?.phone) || "Customer";
}

function formatTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });
}

function formatDateLabel(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return "";
  return d.toLocaleDateString("en-GB", { day: "2-digit", month: "short", year: "numeric" });
}

export default function Inbox() {
  const { t } = useT();

  const [convs, setConvs] = useState<any[]>([]);
  const [sel, setSel] = useState<any>(null);
  const [msgs, setMsgs] = useState<any[]>([]);
  const [text, setText] = useState("");
  const [err, setErr] = useState("");

  const end = useRef<HTMLDivElement>(null);

  const refresh = useCallback(async () => {
    const c = await api("/conversations/").catch(() => null);
    if (c) {
      setConvs(c);
      setSel((s: any) => (s ? c.find((x: any) => x.id === s.id) || s : s));
    }
  }, []);

  useEffect(() => {
    refresh();
    const h = setInterval(refresh, 5000);
    return () => clearInterval(h);
  }, [refresh]);

  useEffect(() => {
    if (!sel) return;
    const loadMessages = () =>
      api(`/conversations/${sel.id}/messages/`)
        .then(setMsgs)
        .catch(() => {});
    loadMessages();
    const h = setInterval(loadMessages, 4000);
    return () => clearInterval(h);
  }, [sel?.id]);

  useEffect(() => {
    end.current?.scrollIntoView({ behavior: "smooth" });
  }, [msgs.length]);

  const setMode = (mode: string) =>
    api(`/conversations/${sel.id}/mode/`, { body: { mode } })
      .then((c) => {
        setSel(c);
        refresh();
      })
      .catch((e) => setErr(e.message));

  async function send() {
    if (!text.trim() || !sel) return;
    setErr("");
    try {
      const m = await api(`/conversations/${sel.id}/reply/`, {
        body: { text },
      });
      setText("");
      setMsgs((ms) => [...ms, m]);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  let lastDate = "";

  return (
    <div className="space-y-4">
      <PageHeader
        title={t("inbox")}
        subtitle="Customer WhatsApp conversations and AI handoff."
      />

      {err && <ErrorState message={err} />}

      <Card className="overflow-hidden grid md:grid-cols-12 h-[calc(100vh-14rem)] min-h-[480px]">
        {/* Conversation list */}
        <div
          className={`md:col-span-4 border-r border-slate-200 overflow-y-auto divide-y divide-slate-100 ${
            sel ? "hidden md:block" : "block"
          }`}
        >
          {convs.length === 0 ? (
            <div className="p-6 text-center text-sm text-slate-500">{t("noData")}</div>
          ) : (
            convs.map((c) => {
              const active = sel?.id === c.id;
              const rawName = (c.customer_name || c.customer?.name || "").trim();
              const label = getConvLabel(c);
              const isHuman = c.mode === "HUMAN";
              return (
                <button
                  key={c.id}
                  type="button"
                  onClick={() => setSel(c)}
                  className={`w-full text-left p-3.5 flex items-start gap-3 transition-colors duration-150 ${
                    active ? "bg-indigo-50/70" : "hover:bg-slate-50"
                  }`}
                >
                  <Avatar name={rawName} />
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center justify-between gap-2">
                      <span className="truncate text-sm font-medium text-slate-900">{label}</span>
                      {c.needs_attention && (
                        <span
                          aria-label="Needs attention"
                          className="h-2 w-2 shrink-0 rounded-full bg-amber-500"
                        />
                      )}
                    </div>
                    <p className="mt-0.5 truncate text-xs text-slate-500">
                      {c.last_message || c.phone}
                    </p>
                    <div className="mt-1.5 flex items-center gap-1.5">
                      <span
                        className={`inline-flex items-center rounded-full px-2 py-0.5 text-[11px] font-medium ${
                          isHuman
                            ? "bg-amber-50 text-amber-800 border border-amber-200"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {isHuman ? "Human" : "AI Auto"}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Thread */}
        <div
          className={`md:col-span-8 flex flex-col min-h-0 bg-slate-50/50 ${
            sel ? "flex" : "hidden md:flex"
          }`}
        >
          {!sel ? (
            <div className="flex-1 flex items-center justify-center p-6">
              <EmptyState
                title="Select a conversation"
                description="Choose a customer from the list to view messages."
              />
            </div>
          ) : (
            <>
              {/* Thread header */}
              <div className="flex items-center justify-between gap-3 border-b border-slate-200 bg-white px-4 py-3">
                <div className="flex items-center gap-2.5 min-w-0">
                  <button
                    type="button"
                    onClick={() => setSel(null)}
                    aria-label="Back to conversations"
                    className="md:hidden inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
                  >
                    ←
                  </button>
                  <Avatar name={(sel.customer_name || sel.customer?.name || "").trim()} />
                  <div className="min-w-0">
                    <div className="truncate text-sm font-semibold text-slate-900">
                      {getConvLabel(sel)}
                    </div>
                    <div className="text-xs text-slate-500 tabular-nums">{formatPhone(sel.phone)}</div>
                  </div>
                </div>

                {sel.mode === "HUMAN" ? (
                  <Button size="sm" variant="secondary" onClick={() => setMode("AI")}>
                    {t("resumeAi")}
                  </Button>
                ) : (
                  <Button size="sm" variant="secondary" onClick={() => setMode("HUMAN")}>
                    {t("takeOver")}
                  </Button>
                )}
              </div>

              {/* Messages */}
              <div className="flex-1 overflow-y-auto p-4 space-y-3">
                {msgs.map((m) => {
                  const dateLabel = formatDateLabel(m.created_at);
                  const showDate = dateLabel && dateLabel !== lastDate;
                  if (dateLabel) lastDate = dateLabel;

                  const isSystem = m.sender === "SYSTEM" || m.direction === "SYSTEM";
                  const isIncoming = m.direction === "IN" || m.sender === "CUSTOMER";

                  return (
                    <div key={m.id} className="space-y-2">
                      {showDate && (
                        <div className="flex justify-center">
                          <span className="rounded-full bg-slate-200/70 px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
                            {dateLabel}
                          </span>
                        </div>
                      )}

                      {isSystem ? (
                        <div className="mx-auto max-w-md rounded-lg border border-slate-200 bg-slate-100/80 px-3.5 py-2.5 text-left">
                          <div className="flex items-center justify-between gap-3 text-xs text-slate-500">
                            <span className="font-medium">Automatic message</span>
                            <span className="tabular-nums">{formatTime(m.created_at)}</span>
                          </div>
                          <div className="mt-1 text-xs text-slate-700 whitespace-pre-line">
                            {renderMessage(m.body || "", true)}
                          </div>
                        </div>
                      ) : (
                        <div className={`flex ${isIncoming ? "justify-start" : "justify-end"}`}>
                          <div
                            className={`max-w-[80%] rounded-lg px-3.5 py-2 text-sm ${
                              isIncoming
                                ? "border border-slate-200 bg-white text-slate-900"
                                : "border border-indigo-200 bg-indigo-50 text-slate-900"
                            }`}
                          >
                            <div className="whitespace-pre-line break-words">
                              {renderMessage(m.body || "")}
                            </div>
                            <div className="mt-1 text-right text-[11px] text-slate-400 tabular-nums">
                              {formatTime(m.created_at)}
                            </div>
                          </div>
                        </div>
                      )}
                    </div>
                  );
                })}
                <div ref={end} />
              </div>

              {/* Reply box */}
              <div className="border-t border-slate-200 bg-white p-3 flex gap-2">
                <input
                  className="flex-1 rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                  placeholder={t("reply")}
                  value={text}
                  onChange={(e) => setText(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && !e.shiftKey) {
                      e.preventDefault();
                      send();
                    }
                  }}
                />
                <Button onClick={send}>{t("send")}</Button>
              </div>
            </>
          )}
        </div>
      </Card>
    </div>
  );
}

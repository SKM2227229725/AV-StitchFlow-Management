
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "@/lib/api";
import { useT } from "@/lib/i18n";

// Convert URLs in message text into safe clickable links.
function renderMessage(body: string) {
  const urlRegex = /https?:\/\/[^\s<>"']+/g;
  const parts = body.split(urlRegex);
  const urls = body.match(urlRegex) || [];

  return parts.flatMap((part, index) => {
    const elements: React.ReactNode[] = [];

    if (part) {
      elements.push(
        <span key={`text-${index}`}>{part}</span>
      );
    }

    if (urls[index]) {
      // Remove common punctuation accidentally included at URL end.
      const match = urls[index].match(/^(.*?)([.,!?;:)]*)$/);
      const url = match?.[1] || urls[index];
      const punctuation = match?.[2] || "";

      elements.push(
        <a
          key={`link-${index}`}
          href={url}
          target="_blank"
          rel="noopener noreferrer"
          className="break-all font-medium text-blue-600 underline hover:text-blue-800"
        >
          {url}
        </a>
      );

      if (punctuation) {
        elements.push(
          <span key={`punctuation-${index}`}>{punctuation}</span>
        );
      }
    }

    return elements;
  });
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
      setSel((s: any) =>
        s ? c.find((x: any) => x.id === s.id) || s : s
      );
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
    api(`/conversations/${sel.id}/mode/`, {
      body: { mode },
    })
      .then(refresh)
      .catch((e) => setErr(e.message));

  async function send() {
    if (!text.trim()) return;

    setErr("");

    try {
      await api(`/conversations/${sel.id}/reply/`, {
        body: { text },
      });

      setText("");
      refresh();

      api(`/conversations/${sel.id}/messages/`).then(setMsgs);
    } catch (e: any) {
      setErr(e.message);
    }
  }

  return (
    <div className="grid gap-3 md:grid-cols-[18rem_1fr]">
      <div
        className={`card max-h-[75vh] overflow-y-auto p-0 ${
          sel ? "hidden md:block" : ""
        }`}
      >
        {convs.length === 0 && (
          <p className="p-4 text-slate-500">{t("noData")}</p>
        )}

        {convs.map((c) => (
          <button
            key={c.id}
            onClick={() => setSel(c)}
            className={`block w-full border-b p-3 text-left ${
              sel?.id === c.id ? "bg-indigo-50" : ""
            }`}
          >
            <div className="flex justify-between">
              <b>{c.customer_name || "+" + c.phone}</b>

              {c.needs_attention && (
                <span className="text-amber-600">⚠</span>
              )}
            </div>

            <div className="truncate text-sm text-slate-500">
              {c.last_message}
            </div>

            <span className="text-xs text-slate-400">
              {c.mode === "AI" ? t("ai") : t("human")}
            </span>
          </button>
        ))}
      </div>

      {sel ? (
        <div className="card flex h-[75vh] flex-col p-0">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b p-3">
            <div>
              <button
                className="mr-2 md:hidden"
                onClick={() => setSel(null)}
              >
                ←
              </button>

              <b>{sel.customer_name || "+" + sel.phone}</b>

              <span
                className={`ml-2 rounded-full px-2 py-0.5 text-xs ${
                  sel.mode === "AI"
                    ? "bg-indigo-100 text-indigo-800"
                    : "bg-amber-100 text-amber-800"
                }`}
              >
                {sel.mode === "AI" ? t("ai") : t("human")}
              </span>
            </div>

            {sel.mode === "AI" ? (
              <button
                className="btn-2"
                onClick={() => setMode("HUMAN")}
              >
                {t("takeOver")}
              </button>
            ) : (
              <button
                className="btn"
                onClick={() => setMode("AI")}
              >
                {t("resumeAi")}
              </button>
            )}
          </div>

          <div className="flex-1 space-y-2 overflow-y-auto bg-slate-50 p-3">
            {msgs.map((m) => (
              <div
                key={m.id}
                className={`flex ${
                  m.direction === "OUT" ? "justify-end" : ""
                }`}
              >
                <div
                  className={`max-w-[80%] whitespace-pre-wrap break-words rounded-lg px-3 py-2 text-sm ${
                    m.direction === "OUT"
                      ? "bg-green-100"
                      : "bg-white"
                  }`}
                >
                  {renderMessage(m.body || "")}

                  {m.direction === "OUT" && (
                    <div className="text-right text-[10px] text-slate-500">
                      {m.sender}
                    </div>
                  )}
                </div>
              </div>
            ))}

            <div ref={end} />
          </div>

          {err && (
            <p className="px-3 text-sm text-red-600">{err}</p>
          )}

          <div className="flex gap-2 border-t p-3">
            <input
              className="input"
              placeholder={t("typeReply")}
              value={text}
              onChange={(e) => setText(e.target.value)}
              onKeyDown={(e) => e.key === "Enter" && send()}
            />

            <button className="btn" onClick={send}>
              {t("send")}
            </button>
          </div>
        </div>
      ) : (
        <div className="card hidden text-slate-500 md:block">
          {t("inbox")}
        </div>
      )}
    </div>
  );
}

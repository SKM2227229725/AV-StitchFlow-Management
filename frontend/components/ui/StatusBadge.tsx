import React from "react";

const STATUS_STYLE: Record<string, { dot: string; pill: string }> = {
  RECEIVED: { dot: "bg-slate-400", pill: "bg-slate-100 text-slate-700" },
  CUTTING: { dot: "bg-amber-500", pill: "bg-amber-50 text-amber-800 border border-amber-200" },
  STITCHING: { dot: "bg-indigo-500", pill: "bg-indigo-50 text-indigo-800 border border-indigo-200" },
  READY: { dot: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-800 border border-emerald-200" },
  DELIVERED: { dot: "bg-emerald-700", pill: "bg-emerald-100 text-emerald-900" },
  CONNECTED: { dot: "bg-emerald-500", pill: "bg-emerald-50 text-emerald-800 border border-emerald-200" },
  DISCONNECTED: { dot: "bg-slate-400", pill: "bg-slate-100 text-slate-700" },
  ERROR: { dot: "bg-red-500", pill: "bg-red-50 text-red-700 border border-red-200" },
};

export function StatusBadge({
  status,
  label,
}: {
  status: string;
  label?: string;
}) {
  const key = status.toUpperCase();
  const style = STATUS_STYLE[key] || STATUS_STYLE.RECEIVED;
  return (
    <span className={`inline-flex items-center gap-1.5 rounded-md px-2 py-0.5 text-xs font-medium ${style.pill}`}>
      <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${style.dot}`} />
      {label || status}
    </span>
  );
}

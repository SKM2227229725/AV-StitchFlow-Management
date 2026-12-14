import React from "react";

export function Avatar({ name }: { name?: string }) {
  const trimmed = (name || "").trim();
  const hasLetters = /[a-zA-Z]/.test(trimmed);
  const initials = hasLetters
    ? trimmed
        .split(/\s+/)
        .slice(0, 2)
        .map((p) => p[0]?.toUpperCase() || "")
        .join("")
    : "";

  return (
    <span
      aria-hidden="true"
      className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-slate-100 text-xs font-medium text-slate-700 border border-slate-200"
    >
      {initials || (
        <svg className="h-4 w-4 text-slate-500" viewBox="0 0 20 20" fill="currentColor">
          <path
            fillRule="evenodd"
            d="M10 9a3 3 0 100-6 3 3 0 000 6zm-7 9a7 7 0 1114 0H3z"
            clipRule="evenodd"
          />
        </svg>
      )}
    </span>
  );
}

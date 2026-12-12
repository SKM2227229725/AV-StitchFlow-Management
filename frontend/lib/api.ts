export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";
export const getToken = () => (typeof window === "undefined" ? null : localStorage.getItem("token"));

export async function api<T = any>(path: string, o: { method?: string; body?: unknown; form?: FormData; auth?: boolean } = {}): Promise<T> {
  const headers: Record<string, string> = {};
  const token = getToken();
  if (o.auth !== false && token) headers.Authorization = `Token ${token}`;
  if (o.body) headers["Content-Type"] = "application/json";
  const r = await fetch(API + path, { method: o.method || (o.body || o.form ? "POST" : "GET"), headers, body: o.form ?? (o.body ? JSON.stringify(o.body) : undefined) });
  if (r.status === 401 && o.auth !== false && typeof window !== "undefined" && path !== "/auth/login/") {
    localStorage.removeItem("token"); window.location.href = "/login";
  }
  const data = await r.json().catch(() => ({}));
  if (!r.ok) throw new Error(errText(data));
  return data as T;
}

export function errText(d: any): string {
  if (!d) return "Error";
  if (typeof d.detail === "string") return d.detail;
  const first = Object.values(d)[0];
  return Array.isArray(first) ? String(first[0]) : typeof first === "string" ? first : "Error";
}

export const isValidMobile = (s: string) => /^\+\d[\d\s-]{7,18}$/.test(s.trim()) && s.replace(/\D/g, "").length >= 8 && s.replace(/\D/g, "").length <= 15;
export const STATUSES = ["RECEIVED", "CUTTING", "STITCHING", "READY", "DELIVERED"] as const;
export const badge: Record<string, string> = { RECEIVED: "bg-slate-100 text-slate-700", CUTTING: "bg-amber-100 text-amber-800", STITCHING: "bg-blue-100 text-blue-800", READY: "bg-green-100 text-green-800", DELIVERED: "bg-emerald-200 text-emerald-900" };

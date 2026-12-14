export const API = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000/api";

type TokenGetter = () => Promise<string | null>;
let _tokenGetter: TokenGetter | null = null;

export function registerTokenGetter(fn: TokenGetter) {
  _tokenGetter = fn;
}

export async function getAuthToken(): Promise<string | null> {
  if (_tokenGetter) {
    try {
      const t = await _tokenGetter();
      if (t) return t;
    } catch {
      // fall through to window.Clerk
    }
  }
  if (typeof window !== "undefined") {
    const clerkSession = (window as any).Clerk?.session;
    if (clerkSession?.getToken) {
      try {
        return await clerkSession.getToken();
      } catch {
        return null;
      }
    }
  }
  return null;
}

export function getActiveWorkspaceId(): string | null {
  if (typeof window === "undefined") return null;
  return localStorage.getItem("active_workspace_id");
}

export function setActiveWorkspaceId(id: number | string) {
  if (typeof window === "undefined") return;
  localStorage.setItem("active_workspace_id", String(id));
}

export async function api<T = any>(
  path: string,
  o: { method?: string; body?: unknown; form?: FormData; auth?: boolean } = {}
): Promise<T> {
  const headers: Record<string, string> = {};
  if (o.auth !== false) {
    const token = await getAuthToken();
    if (token) headers.Authorization = `Bearer ${token}`;
    const wsId = getActiveWorkspaceId();
    if (wsId) headers["X-Workspace-Id"] = wsId;
  }
  if (o.body) headers["Content-Type"] = "application/json";

  const r = await fetch(API + path, {
    method: o.method || (o.body || o.form ? "POST" : "GET"),
    headers,
    body: o.form ?? (o.body ? JSON.stringify(o.body) : undefined),
  });

  const data = await r.json().catch(() => ({}));

  if (r.status === 401 && o.auth !== false && typeof window !== "undefined") {
    const hasClerkSession = Boolean((window as any).Clerk?.session);
    if (!hasClerkSession) {
      window.location.href = "/sign-in";
    }
    throw new Error(errText(data) || "Session expired or unauthorized. Please retry.");
  }

  if (r.status === 403 && data?.code === "NO_WORKSPACE" && typeof window !== "undefined") {
    if (!window.location.pathname.startsWith("/onboarding")) {
      window.location.href = "/onboarding";
    }
    throw new Error(errText(data) || "No workspace found.");
  }

  if (!r.ok) throw new Error(errText(data));
  return data as T;
}

export function errText(d: any): string {
  if (!d) return "Error";
  if (typeof d.detail === "string") return d.detail;
  const first = Object.values(d)[0];
  return Array.isArray(first) ? String(first[0]) : typeof first === "string" ? first : "Error";
}

export const isValidMobile = (s: string) =>
  /^\+\d[\d\s-]{7,18}$/.test(s.trim()) && s.replace(/\D/g, "").length >= 8 && s.replace(/\D/g, "").length <= 15;
export const STATUSES = ["RECEIVED", "CUTTING", "STITCHING", "READY", "DELIVERED"] as const;
export const badge: Record<string, string> = {
  RECEIVED: "bg-slate-100 text-slate-700",
  CUTTING: "bg-amber-100 text-amber-800",
  STITCHING: "bg-blue-100 text-blue-800",
  READY: "bg-green-100 text-green-800",
  DELIVERED: "bg-emerald-200 text-emerald-900",
};

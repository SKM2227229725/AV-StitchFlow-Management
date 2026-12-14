"use client";

import { useEffect, useState } from "react";
import { api } from "@/lib/api";

interface Member {
  id: number;
  user_id: number;
  username: string;
  email: string;
  role: "OWNER" | "ADMIN" | "STAFF";
  status: string;
}

export default function MembersPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [myRole, setMyRole] = useState<string>("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "STAFF">("STAFF");
  const [inviteToken, setInviteToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);

  async function load() {
    setLoading(true);
    setError("");
    try {
      const me = await api("/me/");
      setMyRole(me.role);
      const list = await api<Member[]>("/workspaces/members/");
      setMembers(list);
    } catch (err: any) {
      setError(err?.message || "Unable to load members");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    load();
  }, []);

  async function sendInvite(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setInviteToken("");
    try {
      const res = await api<{ token: string }>("/workspaces/invitations/", {
        body: { email: email.trim(), role },
      });
      setInviteToken(res.token);
      setEmail("");
    } catch (err: any) {
      setError(err?.message || "Failed to create invitation");
    }
  }

  async function changeRole(memberId: number, newRole: string) {
    setError("");
    try {
      await api(`/workspaces/members/${memberId}/`, {
        method: "PATCH",
        body: { role: newRole },
      });
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to update role");
    }
  }

  async function removeMember(memberId: number) {
    setError("");
    try {
      await api(`/workspaces/members/${memberId}/`, { method: "DELETE" });
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to remove member");
    }
  }

  if (loading) return <div className="p-6 text-sm text-slate-500">Loading members...</div>;

  return (
    <div className="max-w-3xl mx-auto p-6 space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">Staff & Members</h1>
        <p className="text-sm text-slate-500">Manage workspace access and roles.</p>
      </div>

      {error && <div className="rounded-lg bg-red-50 border border-red-200 p-3 text-sm text-red-700">{error}</div>}

      <form onSubmit={sendInvite} className="bg-white border border-slate-200 rounded-xl p-4 flex flex-wrap gap-3 items-end">
        <div className="flex-1 min-w-[200px]">
          <label className="block text-xs font-medium text-slate-600 mb-1">Invite by email</label>
          <input
            type="email"
            required
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            placeholder="staff@example.com"
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
          />
        </div>
        <div>
          <label className="block text-xs font-medium text-slate-600 mb-1">Role</label>
          <select
            value={role}
            onChange={(e) => setRole(e.target.value as "ADMIN" | "STAFF")}
            className="rounded-lg border border-slate-300 px-3 py-2 text-sm bg-white"
          >
            <option value="STAFF">Staff</option>
            <option value="ADMIN">Admin</option>
          </select>
        </div>
        <button
          type="submit"
          className="rounded-lg bg-indigo-600 text-white px-4 py-2 text-sm font-medium hover:bg-indigo-700"
        >
          Invite
        </button>
      </form>

      {inviteToken && (
        <div className="rounded-lg bg-indigo-50 border border-indigo-200 p-3 text-xs text-indigo-900 break-all">
          Invitation token created: <span className="font-mono font-semibold">{inviteToken}</span>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-xl divide-y divide-slate-100">
        {members.map((m) => (
          <div key={m.id} className="p-4 flex items-center justify-between gap-4">
            <div>
              <div className="text-sm font-medium text-slate-900">{m.email || m.username}</div>
              <div className="text-xs text-slate-500">{m.role} · {m.status}</div>
            </div>
            {(myRole === "OWNER" || (myRole === "ADMIN" && m.role !== "OWNER")) && (
              <div className="flex items-center gap-2">
                <select
                  value={m.role}
                  onChange={(e) => changeRole(m.id, e.target.value)}
                  className="rounded-lg border border-slate-300 px-2 py-1 text-xs bg-white"
                >
                  <option value="STAFF">STAFF</option>
                  <option value="ADMIN">ADMIN</option>
                  {myRole === "OWNER" && <option value="OWNER">OWNER</option>}
                </select>
                <button
                  onClick={() => removeMember(m.id)}
                  className="text-xs text-red-600 hover:underline px-2 py-1"
                >
                  Remove
                </button>
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

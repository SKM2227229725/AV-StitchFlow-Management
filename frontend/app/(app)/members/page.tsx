"use client";

import { useCallback, useEffect, useState } from "react";
import { api } from "@/lib/api";
import {
  Avatar,
  Button,
  Card,
  Column,
  ConfirmDialog,
  ErrorState,
  Input,
  PageHeader,
  Select,
  Skeleton,
  Table,
} from "@/components/ui";

interface Member {
  id: number;
  user_id: number;
  username: string;
  email: string;
  role: "OWNER" | "ADMIN" | "STAFF";
  status: string;
}

const ROLE_LABEL: Record<string, string> = {
  OWNER: "Owner",
  ADMIN: "Admin",
  STAFF: "Staff",
};

export default function MembersPage() {
  const [members, setMembers] = useState<Member[]>([]);
  const [myRole, setMyRole] = useState<string>("");
  const [myUsername, setMyUsername] = useState<string>("");
  const [myEmail, setMyEmail] = useState<string>("");
  const [email, setEmail] = useState("");
  const [role, setRole] = useState<"ADMIN" | "STAFF">("STAFF");
  const [inviteToken, setInviteToken] = useState("");
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(true);
  const [confirmRemove, setConfirmRemove] = useState<Member | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const me = await api("/me/");
      setMyRole(me.role);
      setMyUsername(me.username || "");
      setMyEmail(me.email || "");
      const list = await api<Member[]>("/workspaces/members/");
      setMembers(list);
    } catch (err: any) {
      setError(err?.message || "Unable to load members");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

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
      setConfirmRemove(null);
      await load();
    } catch (err: any) {
      setError(err?.message || "Failed to remove member");
    }
  }

  const ownerCount = members.filter((m) => m.role === "OWNER" && m.status === "ACTIVE").length;

  const columns: Column<Member>[] = [
    {
      key: "member",
      header: "Member",
      render: (m) => (
        <div className="flex items-center gap-3">
          <Avatar name={m.email || m.username} />
          <div className="min-w-0">
            <div className="truncate font-medium text-slate-900">
              {m.email || m.username}
            </div>
            <div className="text-xs text-slate-500">{ROLE_LABEL[m.role] || m.role}</div>
          </div>
        </div>
      ),
    },
    {
      key: "status",
      header: "Status",
      render: (m) => (
        <span className="inline-flex items-center rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-medium text-slate-700">
          {m.status === "ACTIVE" ? "Active" : m.status}
        </span>
      ),
    },
    {
      key: "actions",
      header: "Role",
      className: "text-right",
      render: (m) => {
        const isSelf =
          (myEmail && m.email && m.email.toLowerCase() === myEmail.toLowerCase()) ||
          (myUsername && m.username === myUsername);
        const isLastOwner = m.role === "OWNER" && ownerCount <= 1;
        const canEdit =
          !isSelf &&
          !isLastOwner &&
          (myRole === "OWNER" || (myRole === "ADMIN" && m.role !== "OWNER"));
        if (!canEdit) {
          return <span className="text-xs text-slate-500">{ROLE_LABEL[m.role] || m.role}</span>;
        }
        return (
          <div className="inline-flex items-center justify-end gap-2">
            <select
              aria-label={`Role for ${m.email || m.username}`}
              value={m.role}
              onChange={(e) => changeRole(m.id, e.target.value)}
              className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-700 focus:outline-none focus:ring-2 focus:ring-indigo-500"
            >
              <option value="STAFF">Staff</option>
              <option value="ADMIN">Admin</option>
              {myRole === "OWNER" && <option value="OWNER">Owner</option>}
            </select>
            <Button
              size="sm"
              variant="ghost"
              className="text-red-600 hover:bg-red-50 hover:text-red-700"
              onClick={() => setConfirmRemove(m)}
            >
              Remove
            </Button>
          </div>
        );
      },
    },
  ];

  return (
    <div className="space-y-6">
      <PageHeader
        title="Members"
        subtitle="Manage workspace access and roles."
      />

      {error && <ErrorState message={error} onRetry={load} />}

      <Card className="p-5">
        <form onSubmit={sendInvite} className="flex flex-wrap items-end gap-3">
          <div className="flex-1 min-w-[220px]">
            <Input
              label="Invite by email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="staff@example.com"
            />
          </div>
          <div className="w-36">
            <Select
              label="Role"
              value={role}
              onChange={(e) => setRole(e.target.value as "ADMIN" | "STAFF")}
            >
              <option value="STAFF">Staff</option>
              <option value="ADMIN">Admin</option>
            </Select>
          </div>
          <Button type="submit">Invite</Button>
        </form>
      </Card>

      {inviteToken && (
        <div className="rounded-lg border border-indigo-200 bg-indigo-50 px-4 py-3 text-xs text-indigo-900 break-all">
          Invitation token created: <span className="font-mono font-semibold">{inviteToken}</span>
        </div>
      )}

      {loading ? (
        <div className="space-y-2">
          <Skeleton className="h-14 w-full" />
          <Skeleton className="h-14 w-full" />
        </div>
      ) : (
        <Table columns={columns} data={members} keyExtractor={(m) => m.id} />
      )}

      <ConfirmDialog
        open={Boolean(confirmRemove)}
        onClose={() => setConfirmRemove(null)}
        onConfirm={() => confirmRemove && removeMember(confirmRemove.id)}
        title="Remove member"
        message={`Remove ${confirmRemove?.email || confirmRemove?.username || "this member"} from the workspace?`}
        confirmLabel="Remove"
        danger
      />
    </div>
  );
}

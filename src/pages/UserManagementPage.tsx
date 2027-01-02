import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  Download,
  EyeOff,
  KeyRound,
  Search,
  Shield,
  Trash2,
  UserPlus,
  X,
} from "lucide-react";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { Badge } from "@/components/ui/Badge";
import {
  createUser,
  listAuditLogs,
  listUsers,
  pruneAuditLogs,
  resetUserPassword,
  toggleUserActive,
} from "@/services/admin";
import { formatDateTime } from "@/services/documents";
import type { AuditLogRecord, UserRecord } from "@/types/admin";

type AuditCategory = "all" | "documents" | "accounts" | "system";

const AUDIT_PAGE_SIZE = 15;

function formatEntityLabel(raw: string): string {
  const key = raw.trim().toLowerCase();
  const map: Record<string, string> = {
    user: "Account",
    document: "Document",
    movement: "Movement",
    database: "Database",
    google_sheets: "Google Sheets",
    sync: "Google Sheets",
    location: "Office",
    setting: "Settings",
  };
  return map[key] ?? raw.replace(/_/g, " ");
}

function formatActionInfo(raw: string): {
  label: string;
  className: string;
} {
  const key = raw.trim().toLowerCase();
  switch (key) {
    case "login":
      return {
        label: "Signed In",
        className:
          "bg-[#f5f6f8] text-[#525560] dark:bg-[#232632] dark:text-[#a8adba]",
      };
    case "create_user":
      return {
        label: "Account Created",
        className:
          "bg-emerald-50 text-emerald-700 dark:bg-emerald-500/15 dark:text-emerald-300",
      };
    case "toggle_user":
    case "deactivate_user":
    case "activate_user":
      return {
        label: "Status Changed",
        className:
          "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      };
    case "reset_password":
      return {
        label: "Password Reset",
        className:
          "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      };
    case "create_backup":
      return {
        label: "Backup Created",
        className:
          "bg-[#eff6ff] text-[#1a6df5] dark:bg-blue-500/15 dark:text-blue-300",
      };
    case "restore_backup":
      return {
        label: "DB Restored",
        className:
          "bg-amber-50 text-amber-700 dark:bg-amber-500/15 dark:text-amber-300",
      };
    case "void":
    case "void_movement":
      return {
        label: "Movement Voided",
        className:
          "bg-red-50 text-red-700 dark:bg-red-500/15 dark:text-red-300",
      };
    case "movement":
    case "record_movement":
      return {
        label: "Movement Logged",
        className:
          "bg-[#eff6ff] text-[#1a6df5] dark:bg-blue-500/15 dark:text-blue-300",
      };
    case "sync":
    case "sync_sheet":
      return {
        label: "Sheet Synced",
        className:
          "bg-[#eff6ff] text-[#1a6df5] dark:bg-blue-500/15 dark:text-blue-300",
      };
    default: {
      const pretty = key
        .split("_")
        .map((w) => (w ? w[0].toUpperCase() + w.slice(1) : ""))
        .join(" ");
      return {
        label: pretty || raw,
        className:
          "bg-[#f5f6f8] text-[#525560] dark:bg-[#232632] dark:text-[#a8adba]",
      };
    }
  }
}

function matchesCategory(entityType: string, category: AuditCategory): boolean {
  if (category === "all") return true;
  const e = entityType.trim().toLowerCase();
  if (category === "documents") {
    return e === "document" || e === "movement";
  }
  if (category === "accounts") {
    return e === "user";
  }
  return e === "database" || e === "google_sheets" || e === "sync" || e === "setting" || e === "location";
}

function exportAuditCsv(logs: AuditLogRecord[]) {
  const headers = ["Timestamp", "Actor", "Entity", "Action", "Details"];
  const escape = (v: string) => `"${v.replace(/"/g, '""')}"`;
  const rows = logs.map((l) => [
    escape(l.createdAt),
    escape(l.actor),
    escape(formatEntityLabel(l.entityType)),
    escape(formatActionInfo(l.action).label),
    escape(l.details ?? ""),
  ]);
  const csv = [headers.join(","), ...rows.map((r) => r.join(","))].join("\n");
  const blob = new Blob([csv], { type: "text/csv;charset=utf-8;" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = `doctrail-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

export function UserManagementPage() {
  const [users, setUsers] = useState<UserRecord[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLogRecord[]>([]);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  // Create user form
  const [username, setUsername] = useState("");
  const [fullName, setFullName] = useState("");
  const [role, setRole] = useState<"admin" | "employee">("employee");
  const [password, setPassword] = useState("");
  const [creating, setCreating] = useState(false);

  // Reset password modal
  const [resetTarget, setResetTarget] = useState<UserRecord | null>(null);
  const [newPassword, setNewPassword] = useState("");

  // Audit Trail filters & pagination
  const [auditSearch, setAuditSearch] = useState("");
  const [auditCategory, setAuditCategory] = useState<AuditCategory>("all");
  const [hideLogins, setHideLogins] = useState(false);
  const [auditPage, setAuditPage] = useState(1);
  const [pruning, setPruning] = useState(false);

  const loadData = useCallback(async () => {
    try {
      const [u, a] = await Promise.all([listUsers(), listAuditLogs(300)]);
      setUsers(u);
      setAuditLogs(a);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const handleCreateUser = async (e: React.FormEvent) => {
    e.preventDefault();
    setCreating(true);
    setError(null);
    setFeedback(null);
    try {
      await createUser({ username, fullName, role, password });
      setUsername("");
      setFullName("");
      setPassword("");
      setFeedback("User account created with Argon2 password hashing.");
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setCreating(false);
    }
  };

  const handleToggleActive = async (user: UserRecord) => {
    setError(null);
    try {
      await toggleUserActive(user.id, !user.isActive);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handleResetPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resetTarget) return;
    setError(null);
    try {
      await resetUserPassword(resetTarget.id, newPassword);
      setResetTarget(null);
      setNewPassword("");
      setFeedback(`Password updated for ${resetTarget.fullName}.`);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  };

  const handlePrune = async (days: number) => {
    setPruning(true);
    setError(null);
    setFeedback(null);
    try {
      const removed = await pruneAuditLogs(days);
      setFeedback(
        days === 0
          ? removed > 0
            ? `Cleared ${removed} sign-in log ${removed === 1 ? "entry" : "entries"}.`
            : "No sign-in logs to clear."
          : removed > 0
            ? `Pruned ${removed} audit ${removed === 1 ? "entry" : "entries"} older than ${days} days.`
            : `No audit logs older than ${days} days.`
      );
      setAuditPage(1);
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setPruning(false);
    }
  };

  const filteredLogs = useMemo(() => {
    const q = auditSearch.trim().toLowerCase();
    return auditLogs.filter((log) => {
      if (hideLogins && log.action.toLowerCase() === "login") return false;
      if (!matchesCategory(log.entityType, auditCategory)) return false;
      if (!q) return true;
      const haystack = [
        log.actor,
        log.entityType,
        formatEntityLabel(log.entityType),
        log.action,
        formatActionInfo(log.action).label,
        log.details ?? "",
      ]
        .join(" ")
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [auditLogs, auditSearch, auditCategory, hideLogins]);

  const totalAuditPages = Math.max(
    1,
    Math.ceil(filteredLogs.length / AUDIT_PAGE_SIZE)
  );
  const safeAuditPage = Math.min(auditPage, totalAuditPages);
  const pagedLogs = useMemo(() => {
    const start = (safeAuditPage - 1) * AUDIT_PAGE_SIZE;
    return filteredLogs.slice(start, start + AUDIT_PAGE_SIZE);
  }, [filteredLogs, safeAuditPage]);

  const activeAdminCount = useMemo(
    () => users.filter((u) => u.role === "admin" && u.isActive).length,
    [users]
  );

  const loginCount = useMemo(
    () =>
      auditLogs.filter((l) => l.action.toLowerCase() === "login").length,
    [auditLogs]
  );

  return (
    <div className="space-y-5">
      {feedback && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-2.5 text-xs font-medium text-emerald-800 dark:border-emerald-500/30 dark:bg-emerald-500/10 dark:text-emerald-300">
          <span>{feedback}</span>
          <button
            type="button"
            onClick={() => setFeedback(null)}
            className="text-emerald-600 hover:text-emerald-800"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}
      {error && (
        <div className="flex items-center justify-between rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs font-medium text-red-700 dark:border-red-500/30 dark:bg-red-500/10 dark:text-red-300">
          <span>{error}</span>
          <button
            type="button"
            onClick={() => setError(null)}
            className="text-red-500 hover:text-red-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {/* Create User Form */}
      <Card>
        <CardHeader className="bg-[#fafbfc]">
          <div className="flex items-center gap-2">
            <UserPlus className="h-4 w-4 text-[#141418] dark:text-white" />
            <h3 className="text-[15px] font-semibold text-[#141418] dark:text-white">
              Add BAC Office Account
            </h3>
          </div>
        </CardHeader>
        <CardContent>
          <form
            onSubmit={handleCreateUser}
            className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5"
          >
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder="Username (e.g. m.santos)"
              className="h-9 rounded-xl border border-[#e6e8ee] bg-white px-3 text-xs font-medium text-[#141418] placeholder:text-[#8c909c] dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
            />
            <input
              type="text"
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Full Name"
              className="h-9 rounded-xl border border-[#e6e8ee] bg-white px-3 text-xs font-medium text-[#141418] placeholder:text-[#8c909c] dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
            />
            <div className="relative flex items-center">
              <select
                value={role}
                onChange={(e) =>
                  setRole(e.target.value as "admin" | "employee")
                }
                className="h-9 w-full appearance-none rounded-xl border border-[#e6e8ee] bg-white pr-8 pl-3 text-xs font-semibold text-[#141418] dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
              >
                <option value="employee">Employee</option>
                <option value="admin">Administrator</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2.5 h-3.5 w-3.5 text-[#757a88]" />
            </div>
            <input
              type="password"
              required
              minLength={6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="Password (min 6 chars)"
              className="h-9 rounded-xl border border-[#e6e8ee] bg-white px-3 text-xs font-medium text-[#141418] placeholder:text-[#8c909c] dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
            />
            <button
              type="submit"
              disabled={creating}
              className="h-9 rounded-xl bg-[#141418] px-4 text-xs font-semibold text-white transition hover:bg-[#24242c] disabled:opacity-50 dark:bg-white dark:text-[#141418] dark:hover:bg-slate-200"
            >
              {creating ? "Creating..." : "Create Account"}
            </button>
          </form>
        </CardContent>
      </Card>

      {/* Accounts Table */}
      <Card className="overflow-hidden">
        <CardHeader className="flex items-center justify-between bg-[#fafbfc]">
          <h3 className="text-[15px] font-semibold text-[#141418] dark:text-white">
            Office Accounts
          </h3>
          <span className="text-xs text-[#757a88] tabular-nums">
            {users.length} {users.length === 1 ? "account" : "accounts"}
          </span>
        </CardHeader>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eceef2] bg-[#fafbfc] text-[11px] font-semibold uppercase tracking-wider text-[#757a88]">
              <tr>
                <th className="px-5 py-3">Username</th>
                <th className="px-5 py-3">Full Name</th>
                <th className="px-5 py-3">Role</th>
                <th className="px-5 py-3">Status</th>
                <th className="px-5 py-3 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f3f7]">
              {users.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-sm text-[#8c909c]"
                  >
                    No user accounts registered yet. Create an Administrator
                    account above.
                  </td>
                </tr>
              ) : (
                users.map((u) => (
                  <tr
                    key={u.id}
                    className="transition-colors hover:bg-[#f7f9fc] dark:hover:bg-[#1f222d]"
                  >
                    <td className="px-5 py-3 font-mono font-semibold text-[#141418] dark:text-white">
                      {u.username}
                    </td>
                    <td className="px-5 py-3 font-medium text-[#141418] dark:text-slate-200">
                      {u.fullName}
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={u.role === "admin" ? "navy" : "pending"}>
                        {u.role.toUpperCase()}
                      </Badge>
                    </td>
                    <td className="px-5 py-3">
                      <Badge variant={u.isActive ? "in" : "neutral"}>
                        {u.isActive ? "Active" : "Inactive"}
                      </Badge>
                    </td>
                    <td className="space-x-2 px-5 py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setResetTarget(u)}
                        className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e8ee] bg-white px-2.5 text-xs font-medium text-[#525560] transition hover:bg-[#f7f8fa] hover:text-[#141418] dark:border-[#272a36] dark:bg-[#16171d] dark:text-slate-300"
                      >
                        <KeyRound className="h-3 w-3" />
                        Reset Password
                      </button>
                      {(() => {
                        const isLastActiveAdmin =
                          u.role === "admin" &&
                          u.isActive &&
                          activeAdminCount <= 1;
                        return (
                          <button
                            type="button"
                            disabled={isLastActiveAdmin}
                            title={
                              isLastActiveAdmin
                                ? "At least one active administrator is required."
                                : undefined
                            }
                            onClick={() => void handleToggleActive(u)}
                            className="inline-flex h-8 items-center rounded-lg border border-[#e6e8ee] bg-white px-2.5 text-xs font-medium text-[#525560] transition hover:bg-[#f7f8fa] hover:text-[#141418] disabled:cursor-not-allowed disabled:opacity-45 dark:border-[#272a36] dark:bg-[#16171d] dark:text-slate-300"
                          >
                            {u.isActive ? "Deactivate" : "Activate"}
                          </button>
                        );
                      })()}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </Card>

      {/* Audit Trail */}
      <Card className="overflow-hidden">
        <CardHeader className="flex flex-wrap items-center justify-between gap-3 bg-[#fafbfc]">
          <div className="flex items-center gap-2.5">
            <Shield className="h-4 w-4 text-[#141418] dark:text-white" />
            <div>
              <h3 className="text-[15px] font-semibold text-[#141418] dark:text-white">
                System Audit Trail
              </h3>
              <p className="text-[11px] text-[#757a88]">
                Auto-capped at 2,000 entries (&lt; 1 MB) · Showing{" "}
                {filteredLogs.length} of {auditLogs.length}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            {loginCount > 0 && (
              <button
                type="button"
                disabled={pruning}
                onClick={() => void handlePrune(0)}
                title="Remove repetitive sign-in entries"
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e8ee] bg-white px-2.5 text-xs font-medium text-[#525560] transition hover:bg-[#f7f8fa] hover:text-[#141418] disabled:opacity-45 dark:border-[#272a36] dark:bg-[#16171d] dark:text-slate-300"
              >
                <Trash2 className="h-3 w-3" />
                Clear Logins ({loginCount})
              </button>
            )}
            <button
              type="button"
              disabled={pruning}
              onClick={() => void handlePrune(90)}
              title="Delete audit logs older than 90 days"
              className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-[#e6e8ee] bg-white px-2.5 text-xs font-medium text-[#525560] transition hover:bg-[#f7f8fa] hover:text-[#141418] disabled:opacity-45 dark:border-[#272a36] dark:bg-[#16171d] dark:text-slate-300"
            >
              Prune &gt; 90d
            </button>
            <button
              type="button"
              disabled={filteredLogs.length === 0}
              onClick={() => exportAuditCsv(filteredLogs)}
              className="inline-flex h-8 items-center gap-1.5 rounded-lg bg-[#141418] px-3 text-xs font-semibold text-white transition hover:bg-[#24242c] disabled:opacity-40 dark:bg-white dark:text-[#141418]"
            >
              <Download className="h-3 w-3" />
              Export CSV
            </button>
          </div>
        </CardHeader>

        {/* Audit Filters */}
        <div className="flex flex-wrap items-center justify-between gap-2.5 border-b border-[#eceef2] bg-white px-5 py-3 dark:border-[#262934] dark:bg-[#16171d]">
          <div className="flex flex-wrap items-center gap-2 flex-1 min-w-[240px]">
            <div className="relative min-w-[220px] flex-1 max-w-xs">
              <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-[#8c909c]" />
              <input
                type="text"
                value={auditSearch}
                onChange={(e) => {
                  setAuditSearch(e.target.value);
                  setAuditPage(1);
                }}
                placeholder="Search actor, action, or details..."
                className="h-8.5 w-full rounded-xl border border-[#e6e8ee] bg-[#fafbfc] pr-7 pl-8 text-xs font-medium text-[#141418] placeholder:text-[#8c909c] dark:border-[#272a36] dark:bg-[#1c1e26] dark:text-white"
              />
              {auditSearch && (
                <button
                  type="button"
                  onClick={() => {
                    setAuditSearch("");
                    setAuditPage(1);
                  }}
                  className="absolute top-1/2 right-2.5 -translate-y-1/2 text-[#8c909c] hover:text-[#141418]"
                >
                  <X className="h-3 w-3" />
                </button>
              )}
            </div>

            <div className="relative flex items-center">
              <select
                aria-label="Filter audit category"
                value={auditCategory}
                onChange={(e) => {
                  setAuditCategory(e.target.value as AuditCategory);
                  setAuditPage(1);
                }}
                className="h-8.5 appearance-none rounded-xl border border-[#e6e8ee] bg-[#fafbfc] pr-7 pl-3 text-xs font-semibold text-[#141418] dark:border-[#272a36] dark:bg-[#1c1e26] dark:text-white"
              >
                <option value="all">All Categories</option>
                <option value="documents">Documents &amp; Movements</option>
                <option value="accounts">Accounts &amp; Logins</option>
                <option value="system">System &amp; Backups</option>
              </select>
              <ChevronDown className="pointer-events-none absolute right-2 h-3.5 w-3.5 text-[#757a88]" />
            </div>

            <button
              type="button"
              onClick={() => {
                setHideLogins((prev) => !prev);
                setAuditPage(1);
              }}
              className={`inline-flex h-8.5 items-center gap-1.5 rounded-xl border px-3 text-xs font-semibold transition ${
                hideLogins
                  ? "border-[#141418] bg-[#141418] text-white dark:border-white dark:bg-white dark:text-[#141418]"
                  : "border-[#e6e8ee] bg-[#fafbfc] text-[#525560] hover:text-[#141418] dark:border-[#272a36] dark:bg-[#1c1e26] dark:text-slate-300"
              }`}
            >
              <EyeOff className="h-3 w-3" />
              Hide logins
            </button>
          </div>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="border-b border-[#eceef2] bg-[#fafbfc] text-[11px] font-semibold uppercase tracking-wider text-[#757a88]">
              <tr>
                <th className="px-5 py-3">Timestamp</th>
                <th className="px-5 py-3">Actor</th>
                <th className="px-5 py-3">Category</th>
                <th className="px-5 py-3">Event</th>
                <th className="px-5 py-3">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#f2f3f7]">
              {pagedLogs.length === 0 ? (
                <tr>
                  <td
                    colSpan={5}
                    className="px-5 py-10 text-center text-sm text-[#8c909c]"
                  >
                    {auditLogs.length === 0
                      ? "No audit entries recorded yet."
                      : "No audit entries match the current filters."}
                  </td>
                </tr>
              ) : (
                pagedLogs.map((log) => {
                  const actionInfo = formatActionInfo(log.action);
                  return (
                    <tr
                      key={log.id}
                      className="transition-colors hover:bg-[#f7f9fc] dark:hover:bg-[#1f222d]"
                    >
                      <td className="whitespace-nowrap px-5 py-3 text-xs text-[#757a88] tabular-nums">
                        {formatDateTime(log.createdAt)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 font-medium text-[#141418] dark:text-white">
                        {log.actor}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3 text-xs font-medium text-[#525560]">
                        {formatEntityLabel(log.entityType)}
                      </td>
                      <td className="whitespace-nowrap px-5 py-3">
                        <span
                          className={`inline-flex rounded-full px-2.5 py-0.5 text-[11px] font-semibold ${actionInfo.className}`}
                        >
                          {actionInfo.label}
                        </span>
                      </td>
                      <td
                        className="max-w-md truncate px-5 py-3 text-xs text-[#525560]"
                        title={log.details ?? undefined}
                      >
                        {log.details ?? "—"}
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* Audit Pagination */}
        {filteredLogs.length > AUDIT_PAGE_SIZE && (
          <div className="flex items-center justify-between border-t border-[#eceef2] bg-[#fafbfc] px-5 py-3 text-xs text-[#757a88] dark:border-[#262934] dark:bg-[#16171d]">
            <span className="tabular-nums">
              Page{" "}
              <span className="font-semibold text-[#141418] dark:text-white">
                {safeAuditPage}
              </span>{" "}
              of{" "}
              <span className="font-semibold text-[#141418] dark:text-white">
                {totalAuditPages}
              </span>
            </span>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                disabled={safeAuditPage <= 1}
                onClick={() => setAuditPage((p) => Math.max(1, p - 1))}
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e6e8ee] bg-white px-2.5 font-medium text-[#525560] transition hover:bg-[#f7f8fa] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#272a36] dark:bg-[#1c1e26] dark:text-slate-200"
              >
                <ChevronLeft className="h-3.5 w-3.5" />
                Prev
              </button>
              <button
                type="button"
                disabled={safeAuditPage >= totalAuditPages}
                onClick={() =>
                  setAuditPage((p) => Math.min(totalAuditPages, p + 1))
                }
                className="inline-flex h-8 items-center gap-1 rounded-lg border border-[#e6e8ee] bg-white px-2.5 font-medium text-[#525560] transition hover:bg-[#f7f8fa] disabled:cursor-not-allowed disabled:opacity-40 dark:border-[#272a36] dark:bg-[#1c1e26] dark:text-slate-200"
              >
                Next
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>
        )}
      </Card>

      {/* Reset Password Modal */}
      {resetTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-4 backdrop-blur-[2px]">
          <Card className="w-full max-w-sm shadow-xl">
            <CardHeader>
              <h3 className="text-sm font-semibold text-[#141418] dark:text-white">
                Reset Password — {resetTarget.fullName}
              </h3>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleResetPassword} className="space-y-4">
                <input
                  type="password"
                  required
                  minLength={6}
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="New password (min 6 characters)"
                  className="h-9 w-full rounded-xl border border-[#e6e8ee] bg-white px-3 text-xs font-medium text-[#141418] dark:border-[#272a36] dark:bg-[#16171d] dark:text-white"
                />
                <div className="flex justify-end gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setResetTarget(null);
                      setNewPassword("");
                    }}
                    className="h-8.5 rounded-xl border border-[#e6e8ee] bg-white px-3 text-xs font-medium text-[#525560] hover:bg-[#f7f8fa] dark:border-[#272a36] dark:bg-[#16171d] dark:text-slate-300"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="h-8.5 rounded-xl bg-[#141418] px-4 text-xs font-semibold text-white hover:bg-[#24242c] dark:bg-white dark:text-[#141418]"
                  >
                    Update Password
                  </button>
                </div>
              </form>
            </CardContent>
          </Card>
        </div>
      )}
    </div>
  );
}

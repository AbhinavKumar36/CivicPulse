import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, ShieldAlert, UserCheck, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";
import type { DemoRole } from "@/types/civic";

const ROLE_HOME: Record<DemoRole, string> = {
  citizen: "/citizen",
  operator: "/operator",
  department_head: "/department",
  worker: "/worker",
};

const ROLE_LABEL: Record<DemoRole, string> = {
  citizen: "Citizen",
  operator: "Central Operator",
  department_head: "Department Head",
  worker: "Field Worker",
};

export function DemoRoleBanner({ dark = false }: { dark?: boolean }) {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [notifOpen, setNotifOpen] = useState(false);

  const { data: context } = useQuery({
    queryKey: ["demo-context"],
    queryFn: civicApi.getCurrentContext,
  });

  const { data: roles } = useQuery({
    queryKey: ["demo-roles"],
    queryFn: civicApi.getDemoRoles,
  });

  const activeRole = context?.active_persona?.role;

  const { data: notifications } = useQuery({
    queryKey: ["notifications", activeRole],
    queryFn: () => civicApi.listNotifications(activeRole),
    enabled: Boolean(activeRole),
  });

  const unreadCount = (notifications || []).filter((n) => !n.is_read).length;

  const markReadMutation = useMutation({
    mutationFn: civicApi.markNotificationRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const switchMutation = useMutation({
    mutationFn: (role: DemoRole) => civicApi.selectDemoRole(role),
    onSuccess: (updated) => {
      setNotifOpen(false);
      queryClient.setQueryData(["demo-context"], updated);
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      if (updated.active_persona) {
        navigate(ROLE_HOME[updated.active_persona.role]);
      }
    },
  });

  return (
    <div
      className={
        dark
          ? "relative border-b border-slate-800 bg-slate-950 text-slate-100"
          : "relative border-b border-border bg-amber-50/90 text-primary-text"
      }
    >
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-md bg-warning px-2 py-0.5 font-semibold text-white">
            <ShieldAlert className="h-3.5 w-3.5" />
            DEMO MODE
          </span>
          <span className={dark ? "text-slate-300" : "text-slate-700"}>
            Bhubaneswar Pilot • Simulated Auth &amp; Mock DigiLocker (Not Production RBAC)
          </span>
          {context?.active_persona ? (
            <span
              className={
                dark
                  ? "inline-flex items-center gap-1 rounded-md bg-slate-800 px-2 py-0.5 text-slate-200"
                  : "inline-flex items-center gap-1 rounded-md bg-white px-2 py-0.5 text-slate-800 border border-border"
              }
            >
              <UserCheck className="h-3.5 w-3.5 text-primary-accent" />
              {context.active_persona.display_name}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setNotifOpen((v) => !v)}
            className={
              dark
                ? "inline-flex items-center gap-1 rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs font-medium hover:bg-slate-800"
                : "inline-flex items-center gap-1 rounded-md border border-border bg-white px-2.5 py-1 text-xs font-medium hover:bg-slate-50"
            }
          >
            <Bell className="h-3.5 w-3.5 text-primary-accent" />
            {unreadCount} unread
          </button>

          <label className="sr-only" htmlFor="demo-role-select">
            Switch demo persona
          </label>
          <select
            id="demo-role-select"
            value={activeRole || "citizen"}
            disabled={switchMutation.isPending || !roles?.length}
            onChange={(e) => switchMutation.mutate(e.target.value as DemoRole)}
            className={
              dark
                ? "rounded-md border border-slate-700 bg-slate-900 px-2.5 py-1 text-xs text-slate-100"
                : "rounded-md border border-border bg-white px-2.5 py-1 text-xs text-primary-text"
            }
          >
            {(roles || []).map((p) => (
              <option key={p.id} value={p.role}>
                Switch Role: {ROLE_LABEL[p.role]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {notifOpen ? (
        <div className="absolute right-4 top-11 z-40 w-80 max-w-[92vw] rounded-xl border border-border bg-white p-3 text-primary-text shadow-xl">
          <div className="flex items-center justify-between border-b border-border pb-2 mb-2">
            <span className="text-xs font-bold">
              Notifications ({activeRole ? ROLE_LABEL[activeRole] : "Demo"})
            </span>
            <button type="button" onClick={() => setNotifOpen(false)} className="text-secondary-text hover:text-primary-text">
              <X className="h-4 w-4" />
            </button>
          </div>
          {!notifications?.length ? (
            <p className="py-4 text-center text-xs text-secondary-text">No notifications in database.</p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {notifications.slice(0, 12).map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-2.5 text-xs space-y-1 ${
                    n.is_read ? "border-border bg-slate-50" : "border-indigo-200 bg-indigo-50/50"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold">{n.title}</span>
                    {!n.is_read ? (
                      <button
                        type="button"
                        onClick={() => markReadMutation.mutate(n.id)}
                        className="inline-flex items-center gap-0.5 text-primary-accent hover:underline shrink-0"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Read
                      </button>
                    ) : null}
                  </div>
                  <p className="text-secondary-text">{n.message}</p>
                  <p className="text-[10px] text-slate-400">{formatDateTime(n.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

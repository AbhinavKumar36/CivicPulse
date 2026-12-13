import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, Eye, ShieldAlert, UserCheck, X } from "lucide-react";
import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { useAccessibility } from "@/app/providers/AccessibilityProvider";
import { useLanguage } from "@/app/providers/LanguageProvider";
import { LanguageSwitcher } from "@/components/shared/LanguageSwitcher";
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

export function DemoRoleBanner() {
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const { t } = useLanguage();
  const [notifOpen, setNotifOpen] = useState(false);
  const [a11yOpen, setA11yOpen] = useState(false);
  const {
    largeText,
    highContrast,
    reducedMotion,
    toggleLargeText,
    toggleHighContrast,
    toggleReducedMotion,
  } = useAccessibility();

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
    <div className="cp-demo-banner relative border-b border-emerald-900 bg-[#0F2922] text-slate-100">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-2 px-4 py-2 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-md bg-amber-600 px-2 py-0.5 font-semibold text-white">
            <ShieldAlert className="h-3.5 w-3.5 text-amber-100" aria-hidden="true" />
            {t("banner.demoMode")}
          </span>
          <span className="text-slate-200">
            {t("banner.subtitle")}
          </span>
          {context?.active_persona ? (
            <span className="inline-flex items-center gap-1 rounded-md border border-white/25 bg-white/10 px-2.5 py-0.5 font-medium text-white">
              <UserCheck className="h-3.5 w-3.5 text-emerald-300" aria-hidden="true" />
              {context.active_persona.display_name}
            </span>
          ) : null}
        </div>

        <div className="flex items-center gap-2">
          <LanguageSwitcher variant="dark" />

          <button
            type="button"
            onClick={() => {
              setA11yOpen((v) => !v);
              setNotifOpen(false);
            }}
            aria-label={t("banner.accessibility")}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20"
          >
            <Eye className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
            <span className="hidden sm:inline">{t("banner.accessibility")}</span>
          </button>

          <button
            type="button"
            onClick={() => {
              setNotifOpen((v) => !v);
              setA11yOpen(false);
            }}
            aria-label={`${t("banner.notifications")} (${unreadCount})`}
            className="inline-flex items-center gap-1.5 rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-medium text-white hover:bg-white/20"
          >
            <Bell className="h-3.5 w-3.5 text-amber-200" aria-hidden="true" />
            <span>{unreadCount} {t("banner.unread")}</span>
          </button>

          <label className="sr-only" htmlFor="demo-role-select">
            Switch demo persona
          </label>
          <select
            id="demo-role-select"
            value={activeRole || "citizen"}
            disabled={switchMutation.isPending || !roles?.length}
            onChange={(e) => switchMutation.mutate(e.target.value as DemoRole)}
            className="rounded-md border border-white/25 bg-white/10 px-2.5 py-1 text-xs font-medium text-white"
          >
            {(roles || []).map((p) => (
              <option key={p.id} value={p.role}>
                {t(`role.${p.role}` as Parameters<typeof t>[0]) || ROLE_LABEL[p.role]}
              </option>
            ))}
          </select>
        </div>
      </div>

      {a11yOpen ? (
        <div className="absolute right-4 top-11 z-40 w-72 rounded-xl border border-border bg-white p-4 text-primary-text shadow-xl space-y-3">
          <div className="flex items-center justify-between border-b border-border pb-2">
            <span className="text-xs font-bold">{t("banner.a11yTitle")}</span>
            <button type="button" onClick={() => setA11yOpen(false)} aria-label={t("common.close")}>
              <X className="h-4 w-4 text-muted-text" />
            </button>
          </div>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>{t("banner.largeText")}</span>
            <input type="checkbox" checked={largeText} onChange={toggleLargeText} className="h-4 w-4 accent-gov-blue" />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>{t("banner.highContrast")}</span>
            <input type="checkbox" checked={highContrast} onChange={toggleHighContrast} className="h-4 w-4 accent-gov-blue" />
          </label>
          <label className="flex items-center justify-between text-xs cursor-pointer">
            <span>{t("banner.reducedMotion")}</span>
            <input type="checkbox" checked={reducedMotion} onChange={toggleReducedMotion} className="h-4 w-4 accent-gov-blue" />
          </label>
        </div>
      ) : null}

      {notifOpen ? (
        <div className="absolute right-4 top-11 z-40 w-80 max-w-[92vw] rounded-xl border border-border bg-white p-3 text-primary-text shadow-xl">
          <div className="flex items-center justify-between border-b border-border pb-2 mb-2">
            <span className="text-xs font-bold">
              Notifications ({activeRole ? ROLE_LABEL[activeRole] : "Demo"})
            </span>
            <button type="button" onClick={() => setNotifOpen(false)} aria-label="Close notifications">
              <X className="h-4 w-4 text-muted-text" />
            </button>
          </div>
          {!notifications?.length ? (
            <p className="py-4 text-center text-xs text-muted-text">No notifications in database.</p>
          ) : (
            <div className="max-h-72 space-y-2 overflow-y-auto">
              {notifications.slice(0, 12).map((n) => (
                <div
                  key={n.id}
                  className={`rounded-lg border p-2.5 text-xs space-y-1 ${
                    n.is_read ? "border-border bg-muted/50" : "border-blue-200 bg-blue-50/60"
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-primary-text">{n.title}</span>
                    {!n.is_read ? (
                      <button
                        type="button"
                        onClick={() => markReadMutation.mutate(n.id)}
                        className="inline-flex items-center gap-0.5 text-gov-blue hover:underline shrink-0"
                      >
                        <CheckCircle2 className="h-3 w-3" />
                        Read
                      </button>
                    ) : null}
                  </div>
                  <p className="text-secondary-text">{n.message}</p>
                  <p className="text-[10px] text-muted-text">{formatDateTime(n.created_at)}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      ) : null}
    </div>
  );
}

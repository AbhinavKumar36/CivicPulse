import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ArrowRight, Bell, CheckCircle2, ClipboardList, FilePlus2, Map, Sparkles, ThumbsUp } from "lucide-react";
import { Link } from "react-router-dom";
import { useLanguage } from "@/app/providers/LanguageProvider";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";

export function CitizenOverviewPage() {
  const queryClient = useQueryClient();
  const { lang, t } = useLanguage();

  const { data: context } = useQuery({
    queryKey: ["demo-context"],
    queryFn: civicApi.getCurrentContext,
  });

  const {
    data: issues,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["issues", "citizen-overview"],
    queryFn: () => civicApi.listIssues(),
  });

  const { data: notifications } = useQuery({
    queryKey: ["notifications", "citizen"],
    queryFn: () => civicApi.listNotifications("citizen"),
  });

  const markRead = useMutation({
    mutationFn: civicApi.markNotificationRead,
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ["notifications"] }),
  });

  const totalCount = issues?.length ?? 0;
  const activeIssues = (issues || []).filter((i) => !["resolved", "closed", "duplicate"].includes(i.status));
  const resolvedIssues = (issues || []).filter((i) => i.status === "resolved" || i.status === "closed");

  return (
    <div className="space-y-6">
      {/* Friendly Welcome Hero Card */}
      <div className="rounded-2xl border border-emerald-200 bg-gradient-to-r from-soft-green via-white to-blue-50/70 p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-white border border-emerald-200 px-3 py-0.5 text-xs font-semibold text-civic-emerald-deep">
              <Sparkles className="h-3.5 w-3.5" />
              {t("citizen.welcome")}, {context?.active_persona?.display_name || t("role.citizen")}
            </span>
            <h2 className="text-2xl font-bold tracking-tight text-primary-text">
              {t("citizen.heroTitle")}
            </h2>
            <p className="text-sm text-secondary-text max-w-xl">
              {t("citizen.heroDesc")}
            </p>
          </div>
          <div className="flex flex-wrap gap-2.5 shrink-0">
            <Link to="/citizen/report">
              <Button variant="emerald" size="lg">
                <FilePlus2 className="h-4 w-4" />
                {t("citizen.reportIssue")}
              </Button>
            </Link>
            <Link to="/citizen/map">
              <Button variant="outline" size="lg">
                <Map className="h-4 w-4 text-gov-blue" />
                {t("citizen.cityMap")}
              </Button>
            </Link>
          </div>
        </div>
      </div>

      {/* Real Database Summary KPIs */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-secondary-text">{t("citizen.totalReports")}</p>
            <p className="mt-1 text-2xl font-bold text-primary-text">{isLoading ? "…" : totalCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-secondary-text">{t("citizen.activeReports")}</p>
            <p className="mt-1 text-2xl font-bold text-gov-blue">{isLoading ? "…" : activeIssues.length}</p>
          </CardContent>
        </Card>
        <Card className="bg-soft-green/50 border-emerald-200">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-civic-emerald-deep">{t("citizen.resolvedIssues")}</p>
            <p className="mt-1 text-2xl font-bold text-civic-emerald">{isLoading ? "…" : resolvedIssues.length}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-primary-text">{t("citizen.recentReports")}</h3>
            <Link to="/citizen/reports" className="inline-flex items-center gap-1 text-xs font-semibold text-gov-blue hover:underline">
              {t("citizen.viewAllReports")} <ArrowRight className="h-3.5 w-3.5" />
            </Link>
          </div>

          {isLoading ? (
            <LoadingState />
          ) : isError ? (
            <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
          ) : !issues?.length ? (
            <EmptyState
              title={lang === "hi" ? "अभी तक कोई नागरिक समस्या दर्ज नहीं हुई है" : "No civic issues reported yet"}
              description={lang === "hi" ? "हमारे 5-चरणीय विज़ार्ड से भुवनेश्वर में पहली समस्या दर्ज करें।" : "Be the first to report a civic issue in Bhubaneswar using our guided 5-step wizard."}
              action={
                <Link to="/citizen/report">
                  <Button variant="emerald" size="sm">{t("citizen.reportIssue")}</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {issues.slice(0, 5).map((issue) => (
                <Card key={issue.id} className="hover:border-slate-300 transition-colors">
                  <CardContent className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between p-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-bold text-gov-blue">
                          {issue.reference_code}
                        </span>
                        <StatusBadge status={issue.status} />
                        <PriorityBadge priority={issue.priority} />
                        <span className="text-xs text-muted-text">{issue.category_name}</span>
                      </div>
                      <p className="text-sm font-semibold text-primary-text">{issue.title}</p>
                      <p className="text-xs text-secondary-text">
                        {issue.location_label || `${issue.latitude.toFixed(4)}, ${issue.longitude.toFixed(4)}`}
                        {issue.ward_name ? ` • ${issue.ward_name}` : ""}
                        {" • "}
                        {formatDateTime(issue.created_at)}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 text-xs text-secondary-text shrink-0">
                      <span className="inline-flex items-center gap-1 rounded-full bg-muted px-2.5 py-1 font-medium">
                        <ThumbsUp className="h-3.5 w-3.5 text-civic-emerald" />
                        {issue.community_support_count ?? 0}
                      </span>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-4">
          <h3 className="text-sm font-bold text-primary-text flex items-center gap-1.5">
            <Bell className="h-4 w-4 text-gov-blue" />
            {t("citizen.notifications")}
          </h3>
          {!notifications?.length ? (
            <EmptyState
              title="No notifications"
              description="Status updates from operators and field crews will appear here."
            />
          ) : (
            <Card>
              <CardHeader className="pb-1">
                <p className="text-xs text-muted-text">{t("citizen.realtimeLabel")}</p>
              </CardHeader>
              <CardContent className="space-y-2">
                {notifications.slice(0, 6).map((n) => (
                  <div
                    key={n.id}
                    className={`rounded-lg border p-3 text-xs space-y-1 ${
                      n.is_read ? "border-border bg-muted/40" : "border-blue-200 bg-blue-50/50"
                    }`}
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-primary-text">{n.title}</span>
                      {!n.is_read ? (
                        <button
                          type="button"
                          onClick={() => markRead.mutate(n.id)}
                          className="inline-flex items-center gap-1 text-gov-blue hover:underline shrink-0"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Read
                        </button>
                      ) : null}
                    </div>
                    <p className="text-secondary-text">{n.message}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}

          <Card className="bg-muted/40">
            <CardContent className="p-4 space-y-2 text-xs">
              <p className="font-bold text-primary-text flex items-center gap-1.5">
                <ClipboardList className="h-4 w-4 text-civic-emerald" />
                Quick Civic Tips
              </p>
              <p className="text-secondary-text leading-relaxed">
                Include a clear photo and landmark so municipal crews can locate and resolve the issue faster.
              </p>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}

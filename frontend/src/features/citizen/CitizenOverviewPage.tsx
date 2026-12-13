import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Bell, CheckCircle2, ClipboardList, FilePlus2 } from "lucide-react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";

export function CitizenOverviewPage() {
  const queryClient = useQueryClient();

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
  const openCount = (issues || []).filter((i) => !["resolved", "closed", "duplicate"].includes(i.status)).length;
  const resolvedCount = (issues || []).filter((i) => i.status === "resolved").length;

  return (
    <div className="space-y-6">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold tracking-tight">Citizen Civic Portal</h2>
          <p className="text-sm text-secondary-text">
            Report municipal issues in Bhubaneswar and track real-time resolution.
          </p>
        </div>
        <div className="flex gap-2">
          <Link to="/citizen/report">
            <Button>
              <FilePlus2 className="h-4 w-4" />
              Report Issue
            </Button>
          </Link>
          <Link to="/citizen/reports">
            <Button variant="secondary">
              <ClipboardList className="h-4 w-4" />
              My Reports
            </Button>
          </Link>
        </div>
      </div>

      {/* Live DB Counts */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-secondary-text">Total Database Reports</p>
            <p className="mt-1 text-2xl font-bold">{isLoading ? "…" : totalCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-secondary-text">Active / In Progress</p>
            <p className="mt-1 text-2xl font-bold text-primary-accent">{isLoading ? "…" : openCount}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-secondary-text">Resolved Issues</p>
            <p className="mt-1 text-2xl font-bold text-success">{isLoading ? "…" : resolvedCount}</p>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="lg:col-span-2 space-y-3">
          <h3 className="text-sm font-semibold text-primary-text">Recent Civic Reports</h3>
          {isLoading ? (
            <LoadingState />
          ) : isError ? (
            <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
          ) : !issues?.length ? (
            <EmptyState
              title="No civic issues reported yet"
              description="The database is currently empty. Submit the first civic report to start the Citizen-to-Operator workflow."
              action={
                <Link to="/citizen/report">
                  <Button size="sm">Submit First Report</Button>
                </Link>
              }
            />
          ) : (
            <div className="space-y-3">
              {issues.slice(0, 5).map((issue) => (
                <Card key={issue.id}>
                  <CardContent className="flex items-start justify-between gap-4 p-4">
                    <div className="space-y-1">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary-accent">
                          {issue.reference_code}
                        </span>
                        <StatusBadge status={issue.status} />
                        <span className="text-xs text-secondary-text">{issue.category_name}</span>
                      </div>
                      <p className="text-sm font-semibold">{issue.title}</p>
                      <p className="text-xs text-secondary-text">
                        {issue.location_label || `${issue.latitude.toFixed(4)}, ${issue.longitude.toFixed(4)}`}
                        {" • "}
                        {formatDateTime(issue.created_at)}
                      </p>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>

        <div className="space-y-3">
          <h3 className="text-sm font-semibold text-primary-text flex items-center gap-1.5">
            <Bell className="h-4 w-4 text-primary-accent" />
            Citizen Notifications
          </h3>
          {!notifications?.length ? (
            <EmptyState
              title="No notifications"
              description="Status updates from operators and field crews will appear here."
            />
          ) : (
            <Card>
              <CardHeader className="pb-1">
                <p className="text-xs text-secondary-text">Latest updates from SQLite</p>
              </CardHeader>
              <CardContent className="space-y-2">
                {notifications.slice(0, 6).map((n) => (
                  <div
                    key={n.id}
                    className="rounded-lg border border-border p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold">{n.title}</span>
                      {!n.is_read ? (
                        <button
                          type="button"
                          onClick={() => markRead.mutate(n.id)}
                          className="inline-flex items-center gap-1 text-primary-accent hover:underline"
                        >
                          <CheckCircle2 className="h-3 w-3" />
                          Mark read
                        </button>
                      ) : null}
                    </div>
                    <p className="text-secondary-text">{n.message}</p>
                  </div>
                ))}
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </div>
  );
}

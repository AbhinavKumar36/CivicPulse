import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { ChevronDown, ChevronUp, FileImage, MapPin, ThumbsUp } from "lucide-react";
import { useState } from "react";
import { Link } from "react-router-dom";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";

function IssueTimelineDrawer({ issueId }: { issueId: string }) {
  const { data, isLoading } = useQuery({
    queryKey: ["issue-detail", issueId],
    queryFn: () => civicApi.getIssue(issueId),
  });

  if (isLoading) return <p className="text-xs text-secondary-text pt-2">Loading timeline...</p>;
  if (!data) return null;

  return (
    <div className="mt-3 border-t border-border pt-3 space-y-3">
      {data.evidence_items.length > 0 ? (
        <div className="space-y-1.5">
          <p className="text-xs font-semibold">Evidence Attachments</p>
          <div className="flex flex-wrap gap-2">
            {data.evidence_items.map((ev) => (
              <a
                key={ev.id}
                href={ev.file_url}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-1.5 rounded-md border border-border bg-slate-50 px-2.5 py-1 text-xs hover:border-primary-accent"
              >
                <FileImage className="h-3.5 w-3.5 text-primary-accent" />
                {ev.file_name} ({ev.evidence_type.replace("_", " ")})
              </a>
            ))}
          </div>
        </div>
      ) : null}

      <div className="space-y-1.5">
        <p className="text-xs font-semibold">Status &amp; Audit History</p>
        <div className="space-y-1.5">
          {data.audit_events.map((ev) => (
            <div key={ev.id} className="flex items-start justify-between gap-2 rounded-md bg-slate-50 px-2.5 py-1.5 text-xs">
              <span>{ev.summary}</span>
              <span className="shrink-0 text-secondary-text">{formatDateTime(ev.created_at)}</span>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}

export function CitizenReportsPage() {
  const queryClient = useQueryClient();
  const [mineOnly, setMineOnly] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const supportMutation = useMutation({
    mutationFn: ({ issueId, supported }: { issueId: string; supported: boolean }) =>
      supported ? civicApi.withdrawIssueSupport(issueId) : civicApi.supportIssue(issueId),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["issue-detail"] });
    },
  });

  const {
    data: issues,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["issues", "citizen-list", mineOnly],
    queryFn: () => civicApi.listIssues({ mine: mineOnly }),
  });

  return (
    <div className="cp-citizen-reports space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <span className="cp-page-eyebrow">CITIZEN SERVICES <span>·</span> BHUBANESWAR</span>
          <h2 className="text-xl font-bold">Report Tracking</h2>
          <p className="text-sm text-secondary-text">
            Live status of civic reports stored in SQLite.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <Button
            size="sm"
            variant={mineOnly ? "secondary" : "primary"}
            onClick={() => setMineOnly(false)}
          >
            All Public Reports
          </Button>
          <Button
            size="sm"
            variant={mineOnly ? "primary" : "secondary"}
            onClick={() => setMineOnly(true)}
          >
            My Reports
          </Button>
          <Link to="/citizen/report">
            <Button size="sm" variant="outline">
              + New Report
            </Button>
          </Link>
        </div>
      </div>

      {isLoading ? (
        <LoadingState />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !issues?.length ? (
        <EmptyState
          title={mineOnly ? "No reports linked to your demo citizen persona" : "No reports found"}
          description="Submit a civic issue to track its lifecycle from Reported through Operator Triage to Field Resolution."
          action={
            <Link to="/citizen/report">
              <Button size="sm">Report an Issue</Button>
            </Link>
          }
        />
      ) : (
        <div className="space-y-3">
          {issues.map((issue) => {
            const expanded = expandedId === issue.id;
            return (
              <Card key={issue.id}>
                <CardContent className="p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                    <div className="space-y-1.5">
                      <div className="flex flex-wrap items-center gap-2">
                        <span className="font-mono text-xs font-semibold text-primary-accent">
                          {issue.reference_code}
                        </span>
                        <StatusBadge status={issue.status} />
                        <PriorityBadge priority={issue.priority} />
                        {issue.is_anonymous ? (
                          <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] text-slate-600">
                            Anonymous
                          </span>
                        ) : null}
                      </div>
                      <h3 className="text-sm font-semibold">{issue.title}</h3>
                      <p className="text-xs text-secondary-text">{issue.description}</p>
                      <div className="flex flex-wrap items-center gap-3 text-xs text-secondary-text pt-1">
                        <span className="inline-flex items-center gap-1">
                          <MapPin className="h-3.5 w-3.5" />
                          {issue.location_label || `${issue.latitude}, ${issue.longitude}`}
                        </span>
                        <span>Category: {issue.category_name}</span>
                        {issue.ward_name ? <span>Ward: {issue.ward_name}</span> : null}
                        {issue.department_name ? <span>Dept: {issue.department_name}</span> : null}
                        <span>Reports: {issue.independent_report_count ?? 1}</span>
                        <span>Supports: {issue.community_support_count ?? 0}</span>
                        <span>Evidence: {issue.evidence_count}</span>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      {issue.status !== "duplicate" ? (
                        <Button
                          size="sm"
                          variant={issue.supported_by_me ? "primary" : "secondary"}
                          disabled={supportMutation.isPending}
                          onClick={() =>
                            supportMutation.mutate({
                              issueId: issue.id,
                              supported: Boolean(issue.supported_by_me),
                            })
                          }
                        >
                          <ThumbsUp className="h-3.5 w-3.5" />
                          {issue.supported_by_me ? "Supported" : "Support"} (
                          {issue.community_support_count ?? 0})
                        </Button>
                      ) : null}

                      <Button
                        size="sm"
                        variant="outline"
                        onClick={() => setExpandedId(expanded ? null : issue.id)}
                      >
                      {expanded ? (
                        <>
                          Hide Timeline <ChevronUp className="h-3.5 w-3.5" />
                        </>
                      ) : (
                        <>
                          Track Status <ChevronDown className="h-3.5 w-3.5" />
                        </>
                      )}
                    </Button>
                    </div>
                  </div>

                  {expanded ? <IssueTimelineDrawer issueId={issue.id} /> : null}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

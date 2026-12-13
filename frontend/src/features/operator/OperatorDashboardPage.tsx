import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Link } from "react-router-dom";
import { AlertTriangle, ArrowRight, Check, Copy, FileImage, LayoutDashboard, Map, MapPin, Search, ShieldAlert, Sparkles } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Bar, BarChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Button } from "@/components/ui/Button";
import { Card, CardContent, CardHeader } from "@/components/ui/Card";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/FormControls";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { geminiApi } from "@/lib/ai/geminiClient";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";
import type { IssuePriority, IssueStatus } from "@/types/civic";

export function OperatorDashboardPage({ mode = "command" }: { mode?: "command" | "issues" }) {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [selectedIssueId, setSelectedIssueId] = useState<string | null>(null);

  const [priority, setPriority] = useState<IssuePriority>("medium");
  const [status, setStatus] = useState<IssueStatus>("triaged");
  const [departmentId, setDepartmentId] = useState("");
  const [notes, setNotes] = useState("");
  const [overrideReason, setOverrideReason] = useState("");
  const [feedback, setFeedback] = useState<string | null>(null);
  const [pendingDupCandidate, setPendingDupCandidate] = useState<{ id: string; ref: string } | null>(null);
  const [aiBrief, setAiBrief] = useState<string | null>(null);
  const [aiError, setAiError] = useState<string | null>(null);

  const {
    data: issues,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["issues", "operator", statusFilter, search],
    queryFn: () =>
      civicApi.listIssues({
        status: statusFilter || undefined,
        search: search || undefined,
      }),
  });

  const { data: departments } = useQuery({
    queryKey: ["departments"],
    queryFn: civicApi.getDepartments,
  });

  useEffect(() => {
    if (!selectedIssueId && issues?.length) {
      setSelectedIssueId(issues[0].id);
    }
  }, [issues, selectedIssueId]);

  const { data: detail, isLoading: detailLoading } = useQuery({
    queryKey: ["issue-detail", selectedIssueId],
    queryFn: () => civicApi.getIssue(selectedIssueId!),
    enabled: Boolean(selectedIssueId),
  });

  useEffect(() => {
    if (detail) {
      setPriority(detail.priority);
      setStatus(detail.status);
      setDepartmentId(detail.department_id || "");
      setNotes("");
      setOverrideReason("");
      setAiBrief(null);
      setAiError(null);
    }
  }, [detail]);

  const triageMutation = useMutation({
    mutationFn: (payload: {
      priority?: IssuePriority;
      priority_override_reason?: string;
      status?: IssueStatus;
      department_id?: string;
      duplicate_of_issue_id?: string;
      notes?: string;
    }) => civicApi.triageIssue(selectedIssueId!, payload),
    onSuccess: (updated) => {
      setFeedback(`Saved triage for ${updated.reference_code}`);
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["issue-detail", updated.id] });
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const aiExplainMutation = useMutation({
    mutationFn: () =>
      geminiApi.explainPriority({
        reference_code: detail?.reference_code,
        title: detail?.title,
        category: detail?.category_name,
        priority: detail?.priority,
        score: detail?.priority_score,
        explanation: detail?.priority_explanation,
      }),
    onSuccess: (res) => {
      setAiError(null);
      setAiBrief(`${res.result.summary} Recommended check: ${res.result.recommended_operator_check}`);
    },
    onError: (err: Error) => setAiError(err.message),
  });

  const statusChartData = useMemo(() => {
    const counts: Record<string, number> = {};
    for (const i of issues || []) {
      counts[i.status] = (counts[i.status] || 0) + 1;
    }
    return Object.entries(counts).map(([name, count]) => ({
      name: name.replace("_", " "),
      count,
    }));
  }, [issues]);

  const total = issues?.length ?? 0;
  const untriaged = (issues || []).filter((i) => i.status === "reported").length;
  const critical = (issues || []).filter((i) => i.priority === "critical").length;

  return (
    <div className="cp-operator-dashboard space-y-5">
      <div className="cp-page-heading">
        <span className="cp-page-eyebrow">
          {mode === "command" ? "COMMAND CENTER" : "ISSUE MANAGEMENT"} <span>·</span> BHUBANESWAR
        </span>
        <h2 className="cp-page-title">
          {mode === "command" ? "City response, at a glance." : "Issue triage & department dispatch."}
        </h2>
        <p>
          {mode === "command"
            ? "Monitor citywide queue metrics, priority breakdowns, and jump into active operations."
            : "Search reports, verify details, adjust priority with audit reasons, link duplicates, and assign departments."}
        </p>
      </div>

      {mode === "command" ? (
        <>
          {/* Light-First KPI Strip */}
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-secondary-text">Visible Queue</p>
                <p className="mt-1 text-2xl font-bold text-primary-text">{total}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-secondary-text">Awaiting Triage</p>
                <p className="mt-1 text-2xl font-bold text-warning">{untriaged}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-secondary-text">Critical Priority</p>
                <p className="mt-1 text-2xl font-bold text-danger">{critical}</p>
              </CardContent>
            </Card>
            <Card>
              <CardContent className="p-4">
                <p className="text-xs font-medium text-secondary-text">Active Departments</p>
                <p className="mt-1 text-2xl font-bold text-gov-blue">{departments?.length ?? 0}</p>
              </CardContent>
            </Card>
          </div>

          {/* Quick Command Shortcuts */}
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <Link
              to="/operator/issues"
              className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 hover:border-emerald-600 transition-colors"
            >
              <div className="flex items-center gap-3">
                <LayoutDashboard className="h-5 w-5 text-emerald-700" />
                <div>
                  <p className="text-sm font-semibold text-primary-text">Open Issue Management</p>
                  <p className="text-xs text-secondary-text">{untriaged} awaiting triage</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-text" />
            </Link>
            <Link
              to="/operator/map"
              className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 hover:border-emerald-600 transition-colors"
            >
              <div className="flex items-center gap-3">
                <Map className="h-5 w-5 text-gov-blue" />
                <div>
                  <p className="text-sm font-semibold text-primary-text">Open Live Civic Map</p>
                  <p className="text-xs text-secondary-text">Wards, markers &amp; hotspots</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-text" />
            </Link>
            <Link
              to="/operator/emergencies"
              className="flex items-center justify-between rounded-xl border border-border bg-surface p-4 hover:border-red-500 transition-colors"
            >
              <div className="flex items-center gap-3">
                <ShieldAlert className="h-5 w-5 text-danger" />
                <div>
                  <p className="text-sm font-semibold text-primary-text">Emergency &amp; SOS Desk</p>
                  <p className="text-xs text-secondary-text">Verify incidents &amp; broadcasts</p>
                </div>
              </div>
              <ArrowRight className="h-4 w-4 text-muted-text" />
            </Link>
          </div>

          {/* Real DB Status Distribution Chart */}
          {statusChartData.length > 0 ? (
            <Card>
              <CardHeader className="pb-1">
                <h3 className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
                  Live Queue Distribution
                </h3>
              </CardHeader>
              <CardContent className="h-40">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={statusChartData}>
                    <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#475569" }} />
                    <YAxis allowDecimals={false} tick={{ fontSize: 11, fill: "#475569" }} />
                    <Tooltip />
                    <Bar dataKey="count" fill="#2563EB" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </CardContent>
            </Card>
          ) : null}
        </>
      ) : null}

      {/* Filters */}
      <Card>
        <CardContent className="flex flex-wrap items-center gap-3 p-3">
          <div className="relative flex-1 min-w-[200px]">
            <Search className="absolute left-3 top-2.5 h-4 w-4 text-muted-text" />
            <Input
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search reference code, title, location..."
              className="pl-9"
            />
          </div>
          <Select
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="w-48"
          >
            <option value="">All Statuses</option>
            <option value="reported">Reported</option>
            <option value="triaged">Triaged</option>
            <option value="assigned">Assigned</option>
            <option value="acknowledged">Acknowledged</option>
            <option value="in_progress">In Progress</option>
            <option value="resolved">Resolved</option>
            <option value="duplicate">Duplicate</option>
          </Select>
        </CardContent>
      </Card>

      {/* Main Split Command Workspace */}
      {isLoading ? (
        <LoadingState label="Loading operator command queue..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !issues?.length ? (
        <EmptyState
          title="Operator queue is empty"
          description="No civic issues match the current filter. Switch to Citizen role to submit a report."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-2 max-h-[70vh] overflow-y-auto pr-1">
            {issues.map((issue) => {
              const selected = issue.id === selectedIssueId;
              return (
                <button
                  key={issue.id}
                  type="button"
                  onClick={() => {
                    setSelectedIssueId(issue.id);
                    setFeedback(null);
                  }}
                  className={`w-full text-left rounded-xl border p-3.5 transition-colors ${
                    selected
                      ? "border-gov-blue bg-blue-50/70 shadow-sm"
                      : "border-border bg-surface hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-gov-blue">
                      {issue.reference_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <PriorityBadge priority={issue.priority} />
                      <StatusBadge status={issue.status} />
                    </div>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-primary-text line-clamp-1">
                    {issue.title}
                  </p>
                  <p className="mt-1 text-xs text-secondary-text">
                    {issue.category_name} • {issue.location_label || "Bhubaneswar"}
                  </p>
                </button>
              );
            })}
          </div>

          <Card className="lg:col-span-7">
            <CardContent className="p-5">
              {detailLoading || !detail ? (
                <LoadingState label="Loading issue details..." />
              ) : (
                <div className="space-y-5">
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-gov-blue">
                          {detail.reference_code}
                        </span>
                        <StatusBadge status={detail.status} />
                        <PriorityBadge priority={detail.priority} />
                      </div>
                      <h3 className="mt-1 text-lg font-bold text-primary-text">{detail.title}</h3>
                      <p className="mt-1 text-xs text-secondary-text flex items-center gap-1.5">
                        <MapPin className="h-3.5 w-3.5 text-civic-emerald" />
                        {detail.location_label} ({detail.latitude.toFixed(4)}, {detail.longitude.toFixed(4)})
                      </p>
                    </div>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={aiExplainMutation.isPending}
                      onClick={() => aiExplainMutation.mutate()}
                    >
                      <Sparkles className="h-3.5 w-3.5 text-gov-blue" />
                      {aiExplainMutation.isPending ? "Analyzing..." : "Gemini AI Brief"}
                    </Button>
                  </div>

                  <p className="text-sm text-secondary-text">{detail.description}</p>

                  {aiError ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-xs text-amber-900">
                      {aiError}
                    </div>
                  ) : null}

                  {aiBrief ? (
                    <div className="rounded-lg border border-blue-200 bg-blue-50/70 p-3 text-xs text-primary-text space-y-1">
                      <p className="font-bold text-gov-blue">Gemini AI Advisory (Human Review Required)</p>
                      <p>{aiBrief}</p>
                    </div>
                  ) : null}

                  {detail.priority_score != null ? (
                    <div className="rounded-lg border border-emerald-200 bg-soft-green p-3 text-xs space-y-1">
                      <p className="font-semibold text-civic-emerald-deep">
                        Explainable Priority Score: {detail.priority_score}/100 ({detail.priority.toUpperCase()})
                      </p>
                      <p className="text-secondary-text">{detail.priority_explanation}</p>
                      {detail.priority_override_reason ? (
                        <p className="text-amber-800 font-medium">
                          Operator Override Reason: {detail.priority_override_reason}
                        </p>
                      ) : null}
                    </div>
                  ) : null}

                  {detail.evidence_items.length > 0 ? (
                    <div className="space-y-2">
                      <p className="text-xs font-semibold uppercase tracking-wider text-muted-text">
                        Evidence ({detail.evidence_items.length})
                      </p>
                      <div className="flex flex-wrap gap-2">
                        {detail.evidence_items.map((ev) => (
                          <a
                            key={ev.id}
                            href={ev.file_url}
                            target="_blank"
                            rel="noreferrer"
                            className="inline-flex items-center gap-1.5 rounded-lg border border-border bg-muted px-3 py-1.5 text-xs text-primary-text hover:border-gov-blue"
                          >
                            <FileImage className="h-3.5 w-3.5 text-gov-blue" />
                            {ev.file_name}
                          </a>
                        ))}
                      </div>
                    </div>
                  ) : null}

                  {detail.duplicate_candidates.length > 0 && detail.status !== "duplicate" ? (
                    <div className="rounded-lg border border-amber-200 bg-amber-50 p-3 space-y-2">
                      <p className="text-xs font-semibold text-amber-900 flex items-center gap-1.5">
                        <AlertTriangle className="h-4 w-4 text-warning" />
                        Potential Duplicate Candidates Nearby (Same Category)
                      </p>
                      {detail.duplicate_candidates.map((cand) => (
                        <div
                          key={cand.id}
                          className="flex items-center justify-between gap-2 rounded bg-white border border-amber-200 px-2.5 py-2 text-xs"
                        >
                          <div>
                            <span className="font-mono font-bold text-gov-blue">{cand.reference_code}</span>{" "}
                            <span className="text-primary-text">{cand.title}</span>
                          </div>
                          <Button
                            size="sm"
                            variant="outline"
                            onClick={() => setPendingDupCandidate({ id: cand.id, ref: cand.reference_code })}
                          >
                            <Copy className="h-3 w-3" />
                            Link Duplicate
                          </Button>
                        </div>
                      ))}
                    </div>
                  ) : null}

                  <div className="rounded-xl border border-border bg-muted/50 p-4 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
                      Operator Triage &amp; Department Dispatch
                    </p>

                    {feedback ? (
                      <div className="flex items-center gap-1.5 rounded-lg bg-soft-green border border-emerald-200 px-3 py-2 text-xs text-success">
                        <Check className="h-4 w-4" />
                        {feedback}
                      </div>
                    ) : null}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                      <div>
                        <label className="mb-1 block text-xs font-medium text-secondary-text">Priority</label>
                        <Select value={priority} onChange={(e) => setPriority(e.target.value as IssuePriority)}>
                          <option value="low">Low</option>
                          <option value="medium">Medium</option>
                          <option value="high">High</option>
                          <option value="critical">Critical</option>
                        </Select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-secondary-text">Status</label>
                        <Select value={status} onChange={(e) => setStatus(e.target.value as IssueStatus)}>
                          <option value="reported">Reported</option>
                          <option value="triaged">Triaged</option>
                          <option value="assigned">Assigned</option>
                          <option value="resolved">Resolved</option>
                          <option value="closed">Closed</option>
                        </Select>
                      </div>
                      <div>
                        <label className="mb-1 block text-xs font-medium text-secondary-text">Assign Department</label>
                        <Select value={departmentId} onChange={(e) => setDepartmentId(e.target.value)}>
                          <option value="">Unassigned</option>
                          {(departments || []).map((dept) => (
                            <option key={dept.id} value={dept.id}>
                              {dept.name}
                            </option>
                          ))}
                        </Select>
                      </div>
                    </div>

                    <Input
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Mandatory reason if changing priority..."
                    />
                    <Input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Dispatch instructions or triage rationale..."
                    />

                    <div className="flex justify-end">
                      <Button
                        variant="emerald"
                        disabled={triageMutation.isPending}
                        onClick={() =>
                          triageMutation.mutate({
                            priority,
                            priority_override_reason: overrideReason,
                            status: departmentId && status === "reported" ? "assigned" : status,
                            department_id: departmentId || undefined,
                            notes,
                          })
                        }
                      >
                        {triageMutation.isPending ? "Saving..." : "Save Triage & Dispatch"}
                      </Button>
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-text">
                      Audit Activity History
                    </p>
                    <div className="space-y-1.5 max-h-44 overflow-y-auto">
                      {detail.audit_events.map((ev) => (
                        <div
                          key={ev.id}
                          className="flex items-start justify-between gap-2 rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs"
                        >
                          <span className="text-primary-text">{ev.summary}</span>
                          <span className="shrink-0 text-muted-text">{formatDateTime(ev.created_at)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={pendingDupCandidate !== null}
        title="Link Issue as Duplicate?"
        description={
          pendingDupCandidate
            ? `Mark this issue as a duplicate of ${pendingDupCandidate.ref}? Source report history will be preserved.`
            : ""
        }
        confirmLabel="Link Duplicate"
        variant="primary"
        isPending={triageMutation.isPending}
        onCancel={() => setPendingDupCandidate(null)}
        onConfirm={() => {
          if (pendingDupCandidate) {
            triageMutation.mutate({
              duplicate_of_issue_id: pendingDupCandidate.id,
              notes: `Marked duplicate of ${pendingDupCandidate.ref}`,
            });
          }
          setPendingDupCandidate(null);
        }}
      />
    </div>
  );
}

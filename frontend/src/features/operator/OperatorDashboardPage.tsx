import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertTriangle, Check, Copy, FileImage, MapPin, Search } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";
import type { IssuePriority, IssueStatus } from "@/types/civic";

export function OperatorDashboardPage() {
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

  const total = issues?.length ?? 0;
  const untriaged = (issues || []).filter((i) => i.status === "reported").length;
  const critical = (issues || []).filter((i) => i.priority === "critical").length;

  return (
    <div className="space-y-4">
      {/* Command KPI Strip (computed from real DB records) */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-xl border border-slate-800 bg-dark-surface p-3.5">
          <p className="text-xs text-slate-400">Visible Queue</p>
          <p className="mt-1 text-2xl font-bold text-white">{total}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-dark-surface p-3.5">
          <p className="text-xs text-slate-400">Awaiting Triage</p>
          <p className="mt-1 text-2xl font-bold text-amber-400">{untriaged}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-dark-surface p-3.5">
          <p className="text-xs text-slate-400">Critical Priority</p>
          <p className="mt-1 text-2xl font-bold text-red-400">{critical}</p>
        </div>
        <div className="rounded-xl border border-slate-800 bg-dark-surface p-3.5">
          <p className="text-xs text-slate-400">Departments Active</p>
          <p className="mt-1 text-2xl font-bold text-indigo-400">{departments?.length ?? 0}</p>
        </div>
      </div>

      {/* Filters */}
      <div className="flex flex-wrap items-center gap-3 rounded-xl border border-slate-800 bg-dark-surface p-3">
        <div className="relative flex-1 min-w-[200px]">
          <Search className="absolute left-3 top-2.5 h-4 w-4 text-slate-400" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search reference code, title, location..."
            className="h-9 w-full rounded-lg border border-slate-700 bg-slate-900 pl-9 pr-3 text-sm text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-primary-accent"
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="h-9 rounded-lg border border-slate-700 bg-slate-900 px-3 text-sm text-slate-100"
        >
          <option value="">All Statuses</option>
          <option value="reported">Reported</option>
          <option value="triaged">Triaged</option>
          <option value="assigned">Assigned</option>
          <option value="acknowledged">Acknowledged</option>
          <option value="in_progress">In Progress</option>
          <option value="resolved">Resolved</option>
          <option value="duplicate">Duplicate</option>
        </select>
      </div>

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
          {/* Left Queue */}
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
                      ? "border-primary-accent bg-indigo-950/50"
                      : "border-slate-800 bg-dark-surface hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-indigo-400">
                      {issue.reference_code}
                    </span>
                    <div className="flex items-center gap-1.5">
                      <PriorityBadge priority={issue.priority} />
                      <StatusBadge status={issue.status} />
                    </div>
                  </div>
                  <p className="mt-1.5 text-sm font-semibold text-white line-clamp-1">
                    {issue.title}
                  </p>
                  <p className="mt-1 text-xs text-slate-400">
                    {issue.category_name} • {issue.location_label || "Bhubaneswar"}
                  </p>
                </button>
              );
            })}
          </div>

          {/* Right Detail & Triage Command Panel */}
          <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-dark-surface p-5">
            {detailLoading || !detail ? (
              <LoadingState label="Loading issue details..." />
            ) : (
              <div className="space-y-5">
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-indigo-400">
                        {detail.reference_code}
                      </span>
                      <StatusBadge status={detail.status} />
                      <PriorityBadge priority={detail.priority} />
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-white">{detail.title}</h3>
                    <p className="mt-1 text-xs text-slate-400 flex items-center gap-1.5">
                      <MapPin className="h-3.5 w-3.5" />
                      {detail.location_label} ({detail.latitude.toFixed(4)}, {detail.longitude.toFixed(4)})
                    </p>
                  </div>
                </div>

                <p className="text-sm text-slate-300">{detail.description}</p>

                {detail.priority_score != null ? (
                  <div className="rounded-lg border border-indigo-800/60 bg-indigo-950/30 p-3 text-xs space-y-1">
                    <p className="font-semibold text-indigo-300">
                      Explainable Priority Score: {detail.priority_score}/100 ({detail.priority.toUpperCase()})
                    </p>
                    <p className="text-slate-300">{detail.priority_explanation}</p>
                    {detail.priority_override_reason ? (
                      <p className="text-amber-300">
                        Operator Override Reason: {detail.priority_override_reason}
                      </p>
                    ) : null}
                  </div>
                ) : null}

                {detail.evidence_items.length > 0 ? (
                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                      Evidence ({detail.evidence_items.length})
                    </p>
                    <div className="flex flex-wrap gap-2">
                      {detail.evidence_items.map((ev) => (
                        <a
                          key={ev.id}
                          href={ev.file_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1.5 rounded-lg border border-slate-700 bg-slate-900 px-3 py-1.5 text-xs text-slate-200 hover:border-indigo-400"
                        >
                          <FileImage className="h-3.5 w-3.5 text-indigo-400" />
                          {ev.file_name}
                        </a>
                      ))}
                    </div>
                  </div>
                ) : null}

                {/* Duplicate Candidates */}
                {detail.duplicate_candidates.length > 0 && detail.status !== "duplicate" ? (
                  <div className="rounded-lg border border-amber-700/60 bg-amber-950/30 p-3 space-y-2">
                    <p className="text-xs font-semibold text-amber-300 flex items-center gap-1.5">
                      <AlertTriangle className="h-4 w-4" />
                      Potential Duplicate Candidates Nearby (Same Category)
                    </p>
                    {detail.duplicate_candidates.map((cand) => (
                      <div
                        key={cand.id}
                        className="flex items-center justify-between gap-2 rounded bg-slate-900/80 px-2.5 py-2 text-xs"
                      >
                        <div>
                          <span className="font-mono text-indigo-400">{cand.reference_code}</span>{" "}
                          <span className="text-slate-200">{cand.title}</span>
                        </div>
                        <Button
                          size="sm"
                          variant="outline"
                          className="border-amber-600 text-amber-300 hover:bg-amber-900/40"
                          onClick={() =>
                            setPendingDupCandidate({ id: cand.id, ref: cand.reference_code })
                          }
                        >
                          <Copy className="h-3 w-3" />
                          Link Duplicate
                        </Button>
                      </div>
                    ))}
                  </div>
                ) : null}

                {/* Triage & Assignment Controls */}
                <div className="rounded-xl border border-slate-800 bg-slate-900/70 p-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Operator Triage &amp; Department Dispatch
                  </p>

                  {feedback ? (
                    <div className="flex items-center gap-1.5 rounded-lg bg-emerald-950/70 border border-emerald-700 px-3 py-2 text-xs text-emerald-300">
                      <Check className="h-4 w-4" />
                      {feedback}
                    </div>
                  ) : null}

                  <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Priority</label>
                      <select
                        value={priority}
                        onChange={(e) => setPriority(e.target.value as IssuePriority)}
                        className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
                      >
                        <option value="low">Low</option>
                        <option value="medium">Medium</option>
                        <option value="high">High</option>
                        <option value="critical">Critical</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Status</label>
                      <select
                        value={status}
                        onChange={(e) => setStatus(e.target.value as IssueStatus)}
                        className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
                      >
                        <option value="reported">Reported</option>
                        <option value="triaged">Triaged</option>
                        <option value="assigned">Assigned</option>
                        <option value="resolved">Resolved</option>
                        <option value="closed">Closed</option>
                      </select>
                    </div>
                    <div>
                      <label className="mb-1 block text-xs text-slate-400">Assign Department</label>
                      <select
                        value={departmentId}
                        onChange={(e) => setDepartmentId(e.target.value)}
                        className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-2.5 text-xs text-slate-100"
                      >
                        <option value="">Unassigned</option>
                        {(departments || []).map((dept) => (
                          <option key={dept.id} value={dept.id}>
                            {dept.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">
                      Priority Override Reason (required if changing priority)
                    </label>
                    <input
                      value={overrideReason}
                      onChange={(e) => setOverrideReason(e.target.value)}
                      placeholder="Mandatory reason when overriding computed priority..."
                      className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  </div>

                  <div>
                    <label className="mb-1 block text-xs text-slate-400">Operator Notes</label>
                    <input
                      value={notes}
                      onChange={(e) => setNotes(e.target.value)}
                      placeholder="Dispatch instructions or triage rationale..."
                      className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100 placeholder:text-slate-500"
                    />
                  </div>

                  <div className="flex justify-end">
                    <Button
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

                {/* Activity History */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Audit Activity History
                  </p>
                  <div className="space-y-1.5 max-h-44 overflow-y-auto">
                    {detail.audit_events.map((ev) => (
                      <div
                        key={ev.id}
                        className="flex items-start justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900/50 px-3 py-2 text-xs"
                      >
                        <span className="text-slate-300">{ev.summary}</span>
                        <span className="shrink-0 text-slate-500">{formatDateTime(ev.created_at)}</span>
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            )}
          </div>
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

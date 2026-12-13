import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, CheckCircle2, Radio, ShieldOff, Sparkles, Users, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { StatusBadge } from "@/components/ui/Badge";
import { Input } from "@/components/ui/FormControls";
import { CivicMap } from "@/components/shared/CivicMap";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { geminiApi } from "@/lib/ai/geminiClient";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";

export function OperatorEmergenciesPage() {
  const queryClient = useQueryClient();
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [sosReason, setSosReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"activate" | "end" | "close" | null>(null);
  const [aiSummary, setAiSummary] = useState<string | null>(null);

  const { data: reports, isLoading: reportsLoading } = useQuery({
    queryKey: ["emergency-reports"],
    queryFn: civicApi.listEmergencyReports,
  });

  const {
    data: incidents,
    isLoading: incidentsLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["emergency-incidents"],
    queryFn: civicApi.listEmergencyIncidents,
  });

  useEffect(() => {
    if (!selectedIncidentId && incidents?.length) {
      setSelectedIncidentId(incidents[0].id);
    }
  }, [incidents, selectedIncidentId]);

  const { data: incidentDetail } = useQuery({
    queryKey: ["emergency-incident", selectedIncidentId],
    queryFn: () => civicApi.getEmergencyIncident(selectedIncidentId!),
    enabled: Boolean(selectedIncidentId),
  });

  const { data: rankedResponders } = useQuery({
    queryKey: ["ranked-responders", selectedIncidentId],
    queryFn: () => civicApi.getRankedResponders(selectedIncidentId!),
    enabled: Boolean(selectedIncidentId),
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["emergency-reports"] });
    queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
    queryClient.invalidateQueries({ queryKey: ["emergency-incident"] });
    queryClient.invalidateQueries({ queryKey: ["ranked-responders"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const reviewMutation = useMutation({
    mutationFn: ({ reportId, decision }: { reportId: string; decision: "verify" | "reject" }) =>
      civicApi.reviewEmergencyReport(reportId, {
        decision,
        severity: "critical",
        notes: decision === "verify" ? "Verified by Central Operator" : "Rejected during triage",
      }),
    onSuccess: (res) => {
      setActionError(null);
      invalidateAll();
      if (res.incident) setSelectedIncidentId(res.incident.id);
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const activateSosMutation = useMutation({
    mutationFn: () =>
      civicApi.activateSos(selectedIncidentId!, sosReason || "Verified emergency requiring multi-department SOS"),
    onSuccess: () => {
      setActionError(null);
      setSosReason("");
      invalidateAll();
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const endSosMutation = useMutation({
    mutationFn: () =>
      civicApi.endSos(selectedIncidentId!, sosReason || "Broadcast window ended; field coordination continues"),
    onSuccess: () => {
      setActionError(null);
      setSosReason("");
      invalidateAll();
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const closeIncidentMutation = useMutation({
    mutationFn: () =>
      civicApi.closeIncident(selectedIncidentId!, sosReason || "Incident resolved and closed by Operator"),
    onSuccess: () => {
      setActionError(null);
      setSosReason("");
      invalidateAll();
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const dispatchMutation = useMutation({
    mutationFn: ({ departmentId, workerId }: { departmentId: string; workerId: string }) =>
      civicApi.dispatchResponder(selectedIncidentId!, {
        department_id: departmentId,
        worker_id: workerId,
        notes: "Dispatched from Operator Command Center",
      }),
    onSuccess: () => {
      setActionError(null);
      invalidateAll();
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const aiEmgMutation = useMutation({
    mutationFn: (report: Record<string, unknown>) => geminiApi.summarizeEmergency(report),
    onSuccess: (res) => {
      setAiSummary(
        `${res.result.risk_summary} | Suggested Depts: ${res.result.suggested_departments.join(", ")}`
      );
    },
    onError: (err: Error) => setActionError(err.message),
  });

  const pendingReports = (reports || []).filter((r) => r.status === "submitted");

  return (
    <div className="cp-emergency-operations space-y-5">
      <div className="cp-page-heading">
        <span className="cp-page-eyebrow">HUMAN-LED RESPONSE <span>·</span> CENTRAL OPERATIONS</span>
        <h2 className="text-xl font-bold text-primary-text flex items-center gap-2">
          <AlertOctagon className="h-5 w-5 text-danger" />
          Emergency Response &amp; SOS Command Center
        </h2>
        <p className="text-xs text-secondary-text">
          Verify incoming emergency reports, control official SOS broadcasts, and monitor multi-department coordination.
        </p>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-red-200 bg-red-50 p-3 text-xs text-danger">
          {actionError}
        </div>
      ) : null}

      {aiSummary ? (
        <div className="rounded-xl border border-blue-200 bg-blue-50/70 p-3 text-xs text-primary-text">
          <strong className="text-gov-blue">Gemini Emergency Summary (Advisory Only — Cannot Activate SOS):</strong>{" "}
          {aiSummary}
        </div>
      ) : null}

      <Card>
        <CardContent className="p-4 space-y-3">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-warning">
            Incoming Emergency Reports Awaiting Verification ({pendingReports.length})
          </h3>
          {reportsLoading ? (
            <LoadingState label="Loading emergency reports..." />
          ) : !pendingReports.length ? (
            <p className="text-xs text-muted-text">No unverified emergency reports in queue.</p>
          ) : (
            <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
              {pendingReports.map((r) => (
                <div key={r.id} className="rounded-xl border border-red-200 bg-red-50/40 p-3.5 space-y-2">
                  <div className="flex items-center justify-between">
                    <span className="font-mono text-xs font-bold text-danger">{r.reference_code}</span>
                    <StatusBadge status={r.status} />
                  </div>
                  <p className="text-sm font-semibold text-primary-text">{r.title}</p>
                  <p className="text-xs text-secondary-text">{r.description}</p>
                  <p className="text-xs text-muted-text">
                    {r.category_name} • {r.location_label}
                  </p>
                  <div className="flex flex-wrap gap-2 pt-1">
                    <Button
                      size="sm"
                      variant="success"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ reportId: r.id, decision: "verify" })}
                    >
                      <CheckCircle2 className="h-3.5 w-3.5" />
                      Verify &amp; Open Incident
                    </Button>
                    <Button
                      size="sm"
                      variant="danger"
                      disabled={reviewMutation.isPending}
                      onClick={() => reviewMutation.mutate({ reportId: r.id, decision: "reject" })}
                    >
                      <XCircle className="h-3.5 w-3.5" />
                      Reject
                    </Button>
                    <Button
                      size="sm"
                      variant="outline"
                      disabled={aiEmgMutation.isPending}
                      onClick={() =>
                        aiEmgMutation.mutate({
                          reference_code: r.reference_code,
                          title: r.title,
                          description: r.description,
                          category: r.category_name,
                          location: r.location_label,
                        })
                      }
                    >
                      <Sparkles className="h-3.5 w-3.5 text-gov-blue" />
                      AI Summary
                    </Button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </CardContent>
      </Card>

      {incidentsLoading ? (
        <LoadingState label="Loading emergency incidents..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !incidents?.length ? (
        <EmptyState
          title="No verified emergency incidents"
          description="Verify an incoming emergency report above to open an incident and manage SOS coordination."
        />
      ) : (
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-12">
          <div className="lg:col-span-5 space-y-3">
            <CivicMap
              heightClass="h-[260px]"
              incidents={incidents}
              onSelectIncident={(id) => setSelectedIncidentId(id)}
            />
            <div className="space-y-2">
              {incidents.map((inc) => (
                <button
                  key={inc.id}
                  type="button"
                  onClick={() => setSelectedIncidentId(inc.id)}
                  className={`w-full text-left rounded-xl border p-3 transition-colors ${
                    inc.id === selectedIncidentId
                      ? "border-danger bg-red-50/70"
                      : "border-border bg-surface hover:border-slate-300"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-danger">
                      {inc.reference_code}
                    </span>
                    <StatusBadge status={inc.status} />
                  </div>
                  <p className="mt-1 text-sm font-semibold text-primary-text">{inc.title}</p>
                  <p className="text-xs text-secondary-text">
                    {inc.severity.toUpperCase()} • {inc.location_label}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <Card className="lg:col-span-7">
            <CardContent className="p-5 space-y-4">
              {!incidentDetail ? (
                <LoadingState />
              ) : (
                <>
                  <div className="flex flex-wrap items-start justify-between gap-2 border-b border-border pb-3">
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-xs font-bold text-danger">
                          {incidentDetail.reference_code}
                        </span>
                        <StatusBadge status={incidentDetail.status} />
                        <span className="rounded bg-red-100 px-2 py-0.5 text-[11px] font-bold text-danger uppercase">
                          {incidentDetail.severity}
                        </span>
                      </div>
                      <h3 className="mt-1 text-lg font-bold text-primary-text">{incidentDetail.title}</h3>
                      <p className="text-xs text-secondary-text">{incidentDetail.location_label}</p>
                    </div>
                  </div>

                  <div className="rounded-xl border border-red-200 bg-red-50/60 p-4 space-y-3">
                    <p className="text-xs font-semibold uppercase tracking-wider text-danger flex items-center gap-1.5">
                      <Radio className="h-4 w-4" />
                      Operator SOS Broadcast Controls
                    </p>
                    <Input
                      value={sosReason}
                      onChange={(e) => setSosReason(e.target.value)}
                      placeholder="Mandatory reason for activating/ending SOS or closing incident..."
                    />
                    <div className="flex flex-wrap gap-2">
                      {!incidentDetail.active_sos && incidentDetail.status !== "closed" ? (
                        <Button
                          variant="danger"
                          size="sm"
                          disabled={activateSosMutation.isPending}
                          onClick={() => setConfirmAction("activate")}
                        >
                          <Radio className="h-3.5 w-3.5" />
                          Activate Official SOS
                        </Button>
                      ) : null}
                      {incidentDetail.active_sos ? (
                        <Button
                          variant="secondary"
                          size="sm"
                          disabled={endSosMutation.isPending}
                          onClick={() => setConfirmAction("end")}
                        >
                          <ShieldOff className="h-3.5 w-3.5" />
                          End SOS Broadcast
                        </Button>
                      ) : null}
                      {!incidentDetail.active_sos && incidentDetail.status !== "closed" ? (
                        <Button
                          variant="outline"
                          size="sm"
                          disabled={closeIncidentMutation.isPending}
                          onClick={() => setConfirmAction("close")}
                        >
                          Close Incident
                        </Button>
                      ) : null}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-secondary-text">
                      Department Acknowledgements ({incidentDetail.acknowledgements.length})
                    </p>
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {incidentDetail.acknowledgements.map((ack) => (
                        <div
                          key={ack.id}
                          className="flex items-center justify-between rounded-lg border border-border bg-muted/40 px-3 py-2 text-xs"
                        >
                          <span className="text-primary-text font-medium">{ack.department_name}</span>
                          <StatusBadge status={ack.status} />
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-secondary-text flex items-center gap-1.5">
                      <Users className="h-4 w-4 text-gov-blue" />
                      Ranked Responders (Simulated Demo Station Locations)
                    </p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {(rankedResponders || []).slice(0, 6).map((w) => (
                        <div
                          key={w.worker_id}
                          className="flex items-center justify-between gap-2 rounded-lg border border-border bg-white px-3 py-2 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-primary-text">
                              {w.worker_name} • Score {w.match_score}
                            </p>
                            <p className="text-secondary-text">
                              {w.department_name} • {w.distance_km} km • Workload: {w.active_workload}
                            </p>
                          </div>
                          <Button
                            size="sm"
                            variant="primary"
                            disabled={dispatchMutation.isPending || incidentDetail.status === "closed"}
                            onClick={() =>
                              dispatchMutation.mutate({
                                departmentId: w.department_id,
                                workerId: w.worker_id,
                              })
                            }
                          >
                            Dispatch
                          </Button>
                        </div>
                      ))}
                    </div>
                  </div>

                  <div className="space-y-2">
                    <p className="text-xs font-semibold uppercase tracking-wider text-muted-text">
                      Emergency Event History
                    </p>
                    <div className="space-y-1.5 max-h-40 overflow-y-auto">
                      {incidentDetail.event_history.map((ev) => (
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
                </>
              )}
            </CardContent>
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={confirmAction !== null}
        title={
          confirmAction === "activate"
            ? "Activate Official SOS Broadcast?"
            : confirmAction === "end"
              ? "End Active SOS Broadcast?"
              : "Close Emergency Incident?"
        }
        description={
          confirmAction === "activate"
            ? "This will alert all Department Heads in Civic Pulse and log an official SOS activation event."
            : confirmAction === "end"
              ? "This ends the SOS broadcast but keeps the incident open for ongoing field coordination."
              : "This permanently marks the incident as closed in the audit log."
        }
        confirmLabel={
          confirmAction === "activate"
            ? "Activate SOS"
            : confirmAction === "end"
              ? "End Broadcast"
              : "Close Incident"
        }
        variant={confirmAction === "activate" ? "danger" : "primary"}
        isPending={
          activateSosMutation.isPending || endSosMutation.isPending || closeIncidentMutation.isPending
        }
        onCancel={() => setConfirmAction(null)}
        onConfirm={() => {
          if (confirmAction === "activate") activateSosMutation.mutate();
          if (confirmAction === "end") endSosMutation.mutate();
          if (confirmAction === "close") closeIncidentMutation.mutate();
          setConfirmAction(null);
        }}
      />
    </div>
  );
}

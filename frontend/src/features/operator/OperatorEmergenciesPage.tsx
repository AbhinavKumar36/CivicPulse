import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, CheckCircle2, Radio, ShieldOff, Users, XCircle } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/Button";
import { StatusBadge } from "@/components/ui/Badge";
import { CivicMap } from "@/components/shared/CivicMap";
import { ConfirmDialog } from "@/components/shared/ConfirmDialog";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";

export function OperatorEmergenciesPage() {
  const queryClient = useQueryClient();
  const [selectedIncidentId, setSelectedIncidentId] = useState<string | null>(null);
  const [sosReason, setSosReason] = useState("");
  const [actionError, setActionError] = useState<string | null>(null);
  const [confirmAction, setConfirmAction] = useState<"activate" | "end" | "close" | null>(null);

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

  const pendingReports = (reports || []).filter((r) => r.status === "submitted");

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-lg font-bold text-white flex items-center gap-2">
            <AlertOctagon className="h-5 w-5 text-red-400" />
            Operator Emergency &amp; SOS Command Center
          </h2>
          <p className="text-xs text-slate-400">
            Verify emergency reports, control official SOS broadcasts, and monitor multi-department coordination.
          </p>
        </div>
      </div>

      {actionError ? (
        <div className="rounded-lg border border-red-700 bg-red-950/60 p-3 text-xs text-red-200">
          {actionError}
        </div>
      ) : null}

      {/* Incoming Unverified Emergency Reports */}
      <div className="rounded-xl border border-slate-800 bg-dark-surface p-4 space-y-3">
        <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-400">
          Incoming Emergency Reports Awaiting Verification ({pendingReports.length})
        </h3>
        {reportsLoading ? (
          <LoadingState label="Loading emergency reports..." />
        ) : !pendingReports.length ? (
          <p className="text-xs text-slate-400">No unverified emergency reports in queue.</p>
        ) : (
          <div className="grid grid-cols-1 gap-3 md:grid-cols-2">
            {pendingReports.map((r) => (
              <div key={r.id} className="rounded-lg border border-slate-700 bg-slate-900 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-xs font-bold text-red-400">{r.reference_code}</span>
                  <StatusBadge status={r.status} />
                </div>
                <p className="text-sm font-semibold text-white">{r.title}</p>
                <p className="text-xs text-slate-300">{r.description}</p>
                <p className="text-xs text-slate-400">
                  {r.category_name} • {r.location_label}
                </p>
                <div className="flex gap-2 pt-1">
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
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Incidents Map + Coordination */}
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
                      ? "border-red-500 bg-red-950/30"
                      : "border-slate-800 bg-dark-surface hover:border-slate-700"
                  }`}
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-bold text-red-400">
                      {inc.reference_code}
                    </span>
                    <StatusBadge status={inc.status} />
                  </div>
                  <p className="mt-1 text-sm font-semibold text-white">{inc.title}</p>
                  <p className="text-xs text-slate-400">
                    {inc.severity.toUpperCase()} • {inc.location_label}
                  </p>
                </button>
              ))}
            </div>
          </div>

          <div className="lg:col-span-7 rounded-xl border border-slate-800 bg-dark-surface p-5 space-y-4">
            {!incidentDetail ? (
              <LoadingState />
            ) : (
              <>
                <div className="flex flex-wrap items-start justify-between gap-2 border-b border-slate-800 pb-3">
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-mono text-xs font-bold text-red-400">
                        {incidentDetail.reference_code}
                      </span>
                      <StatusBadge status={incidentDetail.status} />
                      <span className="rounded bg-red-900/60 px-2 py-0.5 text-[11px] font-bold text-red-200 uppercase">
                        {incidentDetail.severity}
                      </span>
                    </div>
                    <h3 className="mt-1 text-lg font-bold text-white">{incidentDetail.title}</h3>
                    <p className="text-xs text-slate-400">{incidentDetail.location_label}</p>
                  </div>
                </div>

                {/* Operator-Only SOS Controls */}
                <div className="rounded-xl border border-red-800/70 bg-red-950/20 p-4 space-y-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-red-300 flex items-center gap-1.5">
                    <Radio className="h-4 w-4" />
                    Operator SOS Broadcast Controls
                  </p>
                  <input
                    value={sosReason}
                    onChange={(e) => setSosReason(e.target.value)}
                    placeholder="Mandatory reason for activating/ending SOS or closing incident..."
                    className="h-9 w-full rounded-lg border border-slate-700 bg-slate-950 px-3 text-xs text-slate-100"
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
                        className="border-slate-600 text-slate-200"
                        disabled={closeIncidentMutation.isPending}
                        onClick={() => setConfirmAction("close")}
                      >
                        Close Incident
                      </Button>
                    ) : null}
                  </div>
                </div>

                {/* Department Acknowledgements */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Department Acknowledgements ({incidentDetail.acknowledgements.length})
                  </p>
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {incidentDetail.acknowledgements.map((ack) => (
                      <div
                        key={ack.id}
                        className="flex items-center justify-between rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs"
                      >
                        <span className="text-slate-200">{ack.department_name}</span>
                        <StatusBadge status={ack.status} />
                      </div>
                    ))}
                  </div>
                </div>

                {/* Ranked Responders */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400 flex items-center gap-1.5">
                    <Users className="h-4 w-4 text-indigo-400" />
                    Ranked Responders (Simulated Demo Station Locations)
                  </p>
                  <div className="space-y-1.5 max-h-48 overflow-y-auto">
                    {(rankedResponders || []).slice(0, 6).map((w) => (
                      <div
                        key={w.worker_id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-slate-800 bg-slate-900 px-3 py-2 text-xs"
                      >
                        <div>
                          <p className="font-semibold text-white">
                            {w.worker_name} • Score {w.match_score}
                          </p>
                          <p className="text-slate-400">
                            {w.department_name} • {w.distance_km} km • Workload: {w.active_workload}
                          </p>
                        </div>
                        <Button
                          size="sm"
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

                {/* Emergency Event History */}
                <div className="space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-wider text-slate-400">
                    Emergency Event History
                  </p>
                  <div className="space-y-1.5 max-h-40 overflow-y-auto">
                    {incidentDetail.event_history.map((ev) => (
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
              </>
            )}
          </div>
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

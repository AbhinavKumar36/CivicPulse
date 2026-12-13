import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, CheckCircle2, UserPlus } from "lucide-react";
import { useEffect, useState } from "react";
import { Tabs } from "@/components/ui/Tabs";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { Select } from "@/components/ui/FormControls";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { formatDateTime } from "@/lib/utils";

export function DepartmentDashboardPage() {
  const queryClient = useQueryClient();
  const [selectedDeptId, setSelectedDeptId] = useState<string>("");
  const [workerSelection, setWorkerSelection] = useState<Record<string, string>>({});
  const [statusTab, setStatusTab] = useState<"all" | "pending" | "completed">("all");

  const { data: context } = useQuery({
    queryKey: ["demo-context"],
    queryFn: civicApi.getCurrentContext,
  });

  const { data: departments, isLoading: deptsLoading } = useQuery({
    queryKey: ["departments"],
    queryFn: civicApi.getDepartments,
  });

  useEffect(() => {
    if (!selectedDeptId) {
      if (context?.active_persona?.department_id) {
        setSelectedDeptId(context.active_persona.department_id);
      } else if (departments?.length) {
        setSelectedDeptId(departments[0].id);
      }
    }
  }, [context, departments, selectedDeptId]);

  const {
    data: assignments,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["assignments", "department", selectedDeptId],
    queryFn: () => civicApi.listAssignments({ department_id: selectedDeptId || undefined }),
    enabled: Boolean(selectedDeptId),
  });

  const { data: workers } = useQuery({
    queryKey: ["staff", selectedDeptId, "worker"],
    queryFn: () =>
      civicApi.getStaff({ department_id: selectedDeptId, staff_role: "worker" }),
    enabled: Boolean(selectedDeptId),
  });

  const { data: emergencyIncidents } = useQuery({
    queryKey: ["emergency-incidents"],
    queryFn: civicApi.listEmergencyIncidents,
  });

  const ackMutation = useMutation({
    mutationFn: (incidentId: string) =>
      civicApi.acknowledgeDepartmentIncident(incidentId, selectedDeptId, "Acknowledged by Department Head"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const dispatchEmergencyMutation = useMutation({
    mutationFn: ({ incidentId, workerId }: { incidentId: string; workerId: string }) =>
      civicApi.dispatchResponder(incidentId, {
        department_id: selectedDeptId,
        worker_id: workerId,
        notes: "Dispatched by Department Head",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const allocateMutation = useMutation({
    mutationFn: ({ assignmentId, workerId }: { assignmentId: string; workerId: string }) =>
      civicApi.assignWorker(assignmentId, {
        worker_id: workerId,
        notes: "Allocated by Department Head",
      }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  if (deptsLoading) return <LoadingState label="Loading departments..." />;

  const activeIncidents = (emergencyIncidents || []).filter((inc) => inc.status !== "closed");
  const totalDeptTasks = assignments?.length ?? 0;
  const completedDeptTasks = (assignments || []).filter((a) => a.status === "completed").length;
  const unallocatedDeptTasks = (assignments || []).filter((a) => !a.worker_id).length;
  const filteredAssignments = (assignments || []).filter((a) => {
    if (statusTab === "pending") return a.status !== "completed";
    if (statusTab === "completed") return a.status === "completed";
    return true;
  });

  return (
    <div className="cp-department-dashboard space-y-6">
      <div className="cp-page-heading">
        <span className="cp-page-eyebrow">SERVICE DELIVERY <span>·</span> BHUBANESWAR</span>
        <h2 className="cp-page-title">Department &amp; crew coordination</h2>
        <p>Review your team’s assigned reports, acknowledge verified emergencies, and keep work moving.</p>
      </div>
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-secondary-text">Assigned Queue</p>
            <p className="mt-1 text-2xl font-bold text-primary-text">{totalDeptTasks}</p>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <p className="text-xs font-medium text-secondary-text">Awaiting Worker Allocation</p>
            <p className="mt-1 text-2xl font-bold text-warning">{unallocatedDeptTasks}</p>
          </CardContent>
        </Card>
        <Card className="bg-soft-green/50 border-emerald-200">
          <CardContent className="p-4">
            <p className="text-xs font-medium text-civic-emerald-deep">Completed by Crews</p>
            <p className="mt-1 text-2xl font-bold text-civic-emerald">{completedDeptTasks}</p>
          </CardContent>
        </Card>
      </div>
      {activeIncidents.length > 0 ? (
        <div className="rounded-xl border border-red-300 bg-red-50/70 p-4 space-y-3">
          <h3 className="text-sm font-bold text-red-900 flex items-center gap-2">
            <AlertOctagon className="h-4 w-4 text-danger" />
            Active Emergency &amp; SOS Incidents ({activeIncidents.length})
          </h3>
          <div className="space-y-2.5">
            {activeIncidents.map((inc) => {
              const myAck = inc.acknowledgements.find((a) => a.department_id === selectedDeptId);
              const chosenWorker = workerSelection[`emg-${inc.id}`] ?? workers?.[0]?.id ?? "";
              return (
                <div key={inc.id} className="rounded-lg border border-red-200 bg-white p-3.5 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-danger">{inc.reference_code}</span>
                      <StatusBadge status={inc.status} />
                      {myAck ? <StatusBadge status={myAck.status} /> : null}
                    </div>
                    <p className="text-sm font-semibold">{inc.title}</p>
                    <p className="text-xs text-secondary-text">{inc.location_label}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
                    {myAck && myAck.status === "pending" ? (
                      <Button
                        size="sm"
                        variant="danger"
                        disabled={ackMutation.isPending}
                        onClick={() => ackMutation.mutate(inc.id)}
                      >
                        <CheckCircle2 className="h-3.5 w-3.5" />
                        Acknowledge SOS
                      </Button>
                    ) : null}
                    <Select
                      className="w-48"
                      value={chosenWorker}
                      onChange={(e) =>
                        setWorkerSelection((prev) => ({ ...prev, [`emg-${inc.id}`]: e.target.value }))
                      }
                    >
                      {(workers || []).map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </Select>
                    <Button
                      size="sm"
                      disabled={!chosenWorker || dispatchEmergencyMutation.isPending}
                      onClick={() =>
                        dispatchEmergencyMutation.mutate({
                          incidentId: inc.id,
                          workerId: chosenWorker,
                        })
                      }
                    >
                      Dispatch Crew
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : null}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-xl font-bold">Department Operations &amp; Workforce Allocation</h2>
          <p className="text-sm text-secondary-text">
            Review operator-dispatched issues and allocate field crews.
          </p>
        </div>

        <div className="w-full sm:w-72">
          <Select
            value={selectedDeptId}
            onChange={(e) => setSelectedDeptId(e.target.value)}
          >
            {(departments || []).map((dept) => (
              <option key={dept.id} value={dept.id}>
                {dept.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2">
        <Tabs
          active={statusTab}
          onChange={(id) => setStatusTab(id as "all" | "pending" | "completed")}
          tabs={[
            { id: "all", label: "All Assignments", count: totalDeptTasks },
            { id: "pending", label: "Active / Pending", count: totalDeptTasks - completedDeptTasks },
            { id: "completed", label: "Completed", count: completedDeptTasks },
          ]}
        />
      </div>

      {isLoading ? (
        <LoadingState label="Loading assigned department queue..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !filteredAssignments?.length ? (
        <EmptyState
          title="No issues in this department view"
          description="When an Operator dispatches an issue to this department, it will appear here for worker allocation."
        />
      ) : (
        <div className="space-y-3">
          {filteredAssignments.map((item) => {
            const chosenWorker = workerSelection[item.id] ?? item.worker_id ?? workers?.[0]?.id ?? "";
            return (
              <Card key={item.id}>
                <CardContent className="p-4 flex flex-col gap-4 lg:flex-row lg:items-center lg:justify-between">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary-accent">
                        {item.issue_reference_code}
                      </span>
                      <PriorityBadge priority={item.issue_priority} />
                      <StatusBadge status={item.status} />
                      <span className="text-xs text-secondary-text">{item.category_name}</span>
                    </div>
                    <h3 className="text-sm font-semibold">{item.issue_title}</h3>
                    <p className="text-xs text-secondary-text">{item.issue_description}</p>
                    <p className="text-xs text-secondary-text">
                      Location: {item.issue_location_label || `${item.issue_latitude}, ${item.issue_longitude}`}
                      {" • "}Dispatched {formatDateTime(item.created_at)}
                    </p>
                    {item.worker_name ? (
                      <p className="text-xs font-medium text-success">
                        Allocated Worker: {item.worker_name}
                      </p>
                    ) : null}
                  </div>

                  <div className="flex flex-col gap-2 sm:flex-row sm:items-center shrink-0">
                    <Select
                      className="sm:w-56"
                      value={chosenWorker}
                      onChange={(e) =>
                        setWorkerSelection((prev) => ({ ...prev, [item.id]: e.target.value }))
                      }
                    >
                      {(workers || []).map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name} ({w.designation})
                        </option>
                      ))}
                    </Select>
                    <Button
                      size="md"
                      disabled={!chosenWorker || allocateMutation.isPending}
                      onClick={() =>
                        allocateMutation.mutate({
                          assignmentId: item.id,
                          workerId: chosenWorker,
                        })
                      }
                    >
                      <UserPlus className="h-4 w-4" />
                      {item.worker_id ? "Reassign" : "Allocate Worker"}
                    </Button>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

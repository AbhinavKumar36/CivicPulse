import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AlertOctagon, CheckCircle2, MapPin, Play, ThumbsUp, Upload } from "lucide-react";
import { useEffect, useState } from "react";
import { Tabs } from "@/components/ui/Tabs";
import { Button } from "@/components/ui/Button";
import { Card, CardContent } from "@/components/ui/Card";
import { PriorityBadge, StatusBadge } from "@/components/ui/Badge";
import { Input, Select } from "@/components/ui/FormControls";
import { EmptyState, ErrorState, LoadingState } from "@/components/shared/StatePanels";
import { civicApi } from "@/lib/api/client";
import { fileToBase64 } from "@/lib/utils";

export function WorkerTasksPage() {
  const queryClient = useQueryClient();
  const [selectedWorkerId, setSelectedWorkerId] = useState<string>("");
  const [taskTab, setTaskTab] = useState<"active" | "completed">("active");
  const [notesByTask, setNotesByTask] = useState<Record<string, string>>({});
  const [fileByTask, setFileByTask] = useState<Record<string, File | null>>({});

  const { data: context } = useQuery({
    queryKey: ["demo-context"],
    queryFn: civicApi.getCurrentContext,
  });

  const { data: allWorkers } = useQuery({
    queryKey: ["staff", "all-workers"],
    queryFn: () => civicApi.getStaff({ staff_role: "worker" }),
  });

  useEffect(() => {
    if (!selectedWorkerId && allWorkers?.length) {
      const matching = allWorkers.find(
        (w) => w.persona_id && w.persona_id === context?.active_persona?.id
      );
      setSelectedWorkerId(matching ? matching.id : "");
    }
  }, [allWorkers, context, selectedWorkerId]);

  const {
    data: tasks,
    isLoading,
    isError,
    error,
    refetch,
  } = useQuery({
    queryKey: ["assignments", "worker", selectedWorkerId],
    queryFn: () =>
      civicApi.listAssignments({
        worker_id: selectedWorkerId || undefined,
      }),
  });

  const { data: emergencyDispatches } = useQuery({
    queryKey: ["emergency-dispatches", selectedWorkerId],
    queryFn: () => civicApi.listResponderDispatches(selectedWorkerId || undefined),
  });

  const emgProgressMutation = useMutation({
    mutationFn: ({
      dispatchId,
      status,
    }: {
      dispatchId: string;
      status: "acknowledged" | "en_route" | "on_scene" | "completed";
    }) => civicApi.updateResponderProgress(dispatchId, { status }),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["emergency-dispatches"] });
      queryClient.invalidateQueries({ queryKey: ["emergency-incidents"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const progressMutation = useMutation({
    mutationFn: async ({
      assignmentId,
      status,
    }: {
      assignmentId: string;
      status: "acknowledged" | "in_progress" | "completed";
    }) => {
      const file = fileByTask[assignmentId];
      let evidence;
      if (status === "completed" && file) {
        evidence = {
          file_name: file.name,
          mime_type: file.type || "image/png",
          content_base64: await fileToBase64(file),
          caption: "Field completion proof",
          evidence_type: "completion_proof" as const,
        };
      }
      return civicApi.updateWorkerProgress(assignmentId, {
        status,
        notes: notesByTask[assignmentId] || "",
        evidence,
      });
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["assignments"] });
      queryClient.invalidateQueries({ queryKey: ["issues"] });
      queryClient.invalidateQueries({ queryKey: ["issue-detail"] });
      queryClient.invalidateQueries({ queryKey: ["notifications"] });
    },
  });

  const activeTasks = (tasks || []).filter((t) => t.status !== "completed");
  const completedTasks = (tasks || []).filter((t) => t.status === "completed");
  const visibleTasks = taskTab === "active" ? activeTasks : completedTasks;

  return (
    <div className="cp-field-workspace mx-auto max-w-5xl space-y-5">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <span className="cp-page-eyebrow">FIELD OPERATIONS <span>·</span> BHUBANESWAR</span>
          <h2 className="text-xl font-bold">Field Worker Tasks</h2>
          <p className="text-sm text-secondary-text">
            Acknowledge dispatched tasks, update progress, and upload completion proof.
          </p>
        </div>

        <div className="w-full sm:w-64">
          <Select
            value={selectedWorkerId}
            onChange={(e) => setSelectedWorkerId(e.target.value)}
          >
            <option value="">All Field Tasks</option>
            {(allWorkers || []).map((w) => (
              <option key={w.id} value={w.id}>
                {w.name}
              </option>
            ))}
          </Select>
        </div>
      </div>

      <Tabs
        active={taskTab}
        onChange={(id) => setTaskTab(id as "active" | "completed")}
        tabs={[
          { id: "active", label: "Active Tasks", count: activeTasks.length },
          { id: "completed", label: "Completed Tasks", count: completedTasks.length },
        ]}
      />

      {emergencyDispatches && emergencyDispatches.length > 0 ? (
        <div className="space-y-3 rounded-xl border border-red-300 bg-red-50/70 p-4">
          <h3 className="text-sm font-bold text-red-900 flex items-center gap-2">
            <AlertOctagon className="h-4 w-4 text-danger" />
            Emergency Dispatches ({emergencyDispatches.length})
          </h3>
          {emergencyDispatches.map((d) => (
            <Card key={d.id}>
              <CardContent className="p-4 space-y-3">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="font-mono text-xs font-bold text-danger">
                    {d.incident_reference_code}
                  </span>
                  <StatusBadge status={d.status} />
                  <span className="text-xs font-semibold uppercase text-danger">
                    {d.incident_severity}
                  </span>
                </div>
                <p className="text-base font-bold">{d.incident_title}</p>
                <p className="text-xs text-secondary-text">
                  {d.incident_location_label} • Crew: {d.worker_name}
                </p>
                {d.status !== "completed" ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                    <Button
                      size="lg"
                      variant="secondary"
                      disabled={emgProgressMutation.isPending || d.status !== "dispatched"}
                      onClick={() =>
                        emgProgressMutation.mutate({ dispatchId: d.id, status: "acknowledged" })
                      }
                    >
                      Acknowledge
                    </Button>
                    <Button
                      size="lg"
                      variant="primary"
                      disabled={emgProgressMutation.isPending || d.status === "en_route"}
                      onClick={() =>
                        emgProgressMutation.mutate({ dispatchId: d.id, status: "en_route" })
                      }
                    >
                      En Route
                    </Button>
                    <Button
                      size="lg"
                      variant="outline"
                      disabled={emgProgressMutation.isPending || d.status === "on_scene"}
                      onClick={() =>
                        emgProgressMutation.mutate({ dispatchId: d.id, status: "on_scene" })
                      }
                    >
                      On Scene
                    </Button>
                    <Button
                      size="lg"
                      variant="success"
                      disabled={emgProgressMutation.isPending}
                      onClick={() =>
                        emgProgressMutation.mutate({ dispatchId: d.id, status: "completed" })
                      }
                    >
                      Complete
                    </Button>
                  </div>
                ) : (
                  <p className="text-xs font-semibold text-success">Emergency response completed.</p>
                )}
              </CardContent>
            </Card>
          ))}
        </div>
      ) : null}

      {isLoading ? (
        <LoadingState label="Loading field tasks..." />
      ) : isError ? (
        <ErrorState message={(error as Error).message} onRetry={() => refetch()} />
      ) : !visibleTasks?.length ? (
        <EmptyState
          title={taskTab === "active" ? "No active field tasks" : "No completed tasks yet"}
          description="Tasks allocated by a Department Head will appear here with large mobile-friendly action controls."
        />
      ) : (
        <div className="space-y-4">
          {visibleTasks.map((task) => {
            const file = fileByTask[task.id];
            const isCompleted = task.status === "completed";
            return (
              <Card key={task.id}>
                <CardContent className="p-4 space-y-4">
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-semibold text-primary-accent">
                        {task.issue_reference_code}
                      </span>
                      <PriorityBadge priority={task.issue_priority} />
                      <StatusBadge status={task.status} />
                    </div>
                    <h3 className="text-base font-bold">{task.issue_title}</h3>
                    <p className="text-sm text-secondary-text">{task.issue_description}</p>
                    <p className="text-xs text-secondary-text flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" />
                      {task.issue_location_label || `${task.issue_latitude}, ${task.issue_longitude}`}
                      {task.worker_name ? ` • Crew: ${task.worker_name}` : " • Unallocated"}
                    </p>
                  </div>

                  {!isCompleted ? (
                    <div className="space-y-3 border-t border-border pt-3">
                      <Input
                        placeholder="Field progress note (optional)..."
                        value={notesByTask[task.id] || ""}
                        onChange={(e) =>
                          setNotesByTask((prev) => ({ ...prev, [task.id]: e.target.value }))
                        }
                      />

                      <label className="flex cursor-pointer items-center gap-2 rounded-lg border border-dashed border-border bg-slate-50 px-3 py-3 text-xs text-secondary-text">
                        <Upload className="h-4 w-4 text-primary-accent" />
                        <span>
                          {file ? file.name : "Attach completion proof photo (optional)"}
                        </span>
                        <input
                          type="file"
                          accept="image/*"
                          className="hidden"
                          onChange={(e) =>
                            setFileByTask((prev) => ({
                              ...prev,
                              [task.id]: e.target.files?.[0] || null,
                            }))
                          }
                        />
                      </label>

                      <div className="grid grid-cols-1 gap-2 sm:grid-cols-3">
                        <Button
                          size="lg"
                          variant="secondary"
                          disabled={progressMutation.isPending || task.status !== "assigned"}
                          onClick={() =>
                            progressMutation.mutate({
                              assignmentId: task.id,
                              status: "acknowledged",
                            })
                          }
                        >
                          <ThumbsUp className="h-4 w-4" />
                          Acknowledge
                        </Button>
                        <Button
                          size="lg"
                          variant="primary"
                          disabled={
                            progressMutation.isPending || task.status === "in_progress"
                          }
                          onClick={() =>
                            progressMutation.mutate({
                              assignmentId: task.id,
                              status: "in_progress",
                            })
                          }
                        >
                          <Play className="h-4 w-4" />
                          Start Work
                        </Button>
                        <Button
                          size="lg"
                          variant="success"
                          disabled={progressMutation.isPending}
                          onClick={() =>
                            progressMutation.mutate({
                              assignmentId: task.id,
                              status: "completed",
                            })
                          }
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Complete
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div className="rounded-lg bg-emerald-50 border border-emerald-200 p-3 text-xs font-medium text-emerald-800">
                      Task completed and issue marked resolved.
                    </div>
                  )}
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}
    </div>
  );
}

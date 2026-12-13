import type {
  AssignmentQueueItem,
  CreateIssuePayload,
  DemoContext,
  DemoPersona,
  DemoRole,
  Department,
  EmergencyCategory,
  EmergencyIncident,
  EmergencyReport,
  EvidencePayload,
  HealthResponse,
  Hotspot,
  IssueAssignment,
  IssueCategory,
  IssueDetail,
  IssuePriority,
  IssueStatus,
  IssueSummary,
  NotificationItem,
  PriorityAnalysis,
  RankedResponder,
  StaffProfile,
  WardInfo,
  WorkerEmergencyDispatch,
} from "@/types/civic";

const API_BASE = (import.meta.env.VITE_API_BASE_URL as string | undefined) || "/api/v1";

export class ApiError extends Error {
  status: number;
  constructor(message: string, status: number) {
    super(message);
    this.status = status;
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...(init?.headers || {}),
    },
    ...init,
  });

  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const body = await res.json();
      if (body?.detail) detail = String(body.detail);
    } catch {
      // ignore json parse error
    }
    throw new ApiError(detail, res.status);
  }

  return (await res.json()) as T;
}

export const civicApi = {
  getHealth: () => request<HealthResponse>("/health"),

  getDemoRoles: () => request<DemoPersona[]>("/demo/roles"),
  getCurrentContext: () => request<DemoContext>("/demo/current-context"),
  selectDemoRole: (role: DemoRole) =>
    request<DemoContext>("/demo/select-role", {
      method: "POST",
      body: JSON.stringify({ role }),
    }),

  getDepartments: () => request<Department[]>("/departments"),
  getCategories: () => request<IssueCategory[]>("/categories"),
  getStaff: (params?: { department_id?: string; staff_role?: string }) => {
    const q = new URLSearchParams();
    if (params?.department_id) q.set("department_id", params.department_id);
    if (params?.staff_role) q.set("staff_role", params.staff_role);
    const qs = q.toString();
    return request<StaffProfile[]>(`/staff${qs ? `?${qs}` : ""}`);
  },

  listIssues: (params?: {
    status?: string;
    priority?: string;
    department_id?: string;
    ward_name?: string;
    mine?: boolean;
    search?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.status) q.set("status", params.status);
    if (params?.priority) q.set("priority", params.priority);
    if (params?.department_id) q.set("department_id", params.department_id);
    if (params?.ward_name) q.set("ward_name", params.ward_name);
    if (params?.mine) q.set("mine", "true");
    if (params?.search) q.set("search", params.search);
    const qs = q.toString();
    return request<IssueSummary[]>(`/issues${qs ? `?${qs}` : ""}`);
  },

  supportIssue: (issueId: string) =>
    request<IssueDetail>(`/issues/${issueId}/support`, { method: "POST" }),

  withdrawIssueSupport: (issueId: string) =>
    request<IssueDetail>(`/issues/${issueId}/support`, { method: "DELETE" }),

  getWards: () => request<WardInfo[]>("/wards"),

  getWardsGeoJson: () => request<GeoJSON.FeatureCollection>("/wards/geojson"),

  getIssue: (issueId: string) => request<IssueDetail>(`/issues/${issueId}`),

  createIssue: (payload: CreateIssuePayload) =>
    request<IssueDetail>("/issues", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  triageIssue: (
    issueId: string,
    payload: {
      priority?: IssuePriority;
      priority_override_reason?: string;
      status?: IssueStatus;
      department_id?: string;
      duplicate_of_issue_id?: string;
      notes?: string;
    }
  ) =>
    request<IssueDetail>(`/issues/${issueId}/triage`, {
      method: "PATCH",
      body: JSON.stringify(payload),
    }),

  listAssignments: (params?: {
    department_id?: string;
    worker_id?: string;
    status?: string;
  }) => {
    const q = new URLSearchParams();
    if (params?.department_id) q.set("department_id", params.department_id);
    if (params?.worker_id) q.set("worker_id", params.worker_id);
    if (params?.status) q.set("status", params.status);
    const qs = q.toString();
    return request<AssignmentQueueItem[]>(`/assignments${qs ? `?${qs}` : ""}`);
  },

  assignWorker: (assignmentId: string, payload: { worker_id: string; notes?: string }) =>
    request<IssueAssignment>(`/assignments/${assignmentId}/assign-worker`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  updateWorkerProgress: (
    assignmentId: string,
    payload: {
      status: "acknowledged" | "in_progress" | "completed";
      notes?: string;
      evidence?: EvidencePayload;
    }
  ) =>
    request<IssueAssignment>(`/assignments/${assignmentId}/progress`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listNotifications: (role?: string) => {
    const q = new URLSearchParams();
    if (role) q.set("role", role);
    const qs = q.toString();
    return request<NotificationItem[]>(`/notifications${qs ? `?${qs}` : ""}`);
  },

  markNotificationRead: (notificationId: string) =>
    request<NotificationItem>(`/notifications/${notificationId}/read`, {
      method: "POST",
    }),

  // --- Sprint 2: Intelligence & Emergency SOS ---

  getHotspots: (radiusKm = 1.2) =>
    request<Hotspot[]>(`/intelligence/hotspots?radius_km=${radiusKm}`),

  getIssuePriorityAnalysis: (issueId: string) =>
    request<PriorityAnalysis>(`/issues/${issueId}/priority-analysis`),

  getEmergencyCategories: () =>
    request<EmergencyCategory[]>("/emergency-categories"),

  listEmergencyReports: () =>
    request<EmergencyReport[]>("/emergencies/reports"),

  submitEmergencyReport: (payload: CreateIssuePayload) =>
    request<EmergencyReport>("/emergencies/reports", {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  reviewEmergencyReport: (
    reportId: string,
    payload: { decision: "verify" | "reject"; severity?: "high" | "critical" | "catastrophic"; notes?: string }
  ) =>
    request<{ report: EmergencyReport; incident: EmergencyIncident | null }>(
      `/emergencies/reports/${reportId}/review`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),

  listEmergencyIncidents: () =>
    request<EmergencyIncident[]>("/emergencies/incidents"),

  getEmergencyIncident: (incidentId: string) =>
    request<EmergencyIncident>(`/emergencies/incidents/${incidentId}`),

  activateSos: (incidentId: string, reason: string) =>
    request<EmergencyIncident>(`/emergencies/incidents/${incidentId}/activate-sos`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),

  endSos: (incidentId: string, reason: string) =>
    request<EmergencyIncident>(`/emergencies/incidents/${incidentId}/end-sos`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),

  closeIncident: (incidentId: string, reason: string) =>
    request<EmergencyIncident>(`/emergencies/incidents/${incidentId}/close`, {
      method: "POST",
      body: JSON.stringify({ reason }),
    }),

  acknowledgeDepartmentIncident: (incidentId: string, department_id: string, notes = "") =>
    request<EmergencyIncident>(`/emergencies/incidents/${incidentId}/acknowledge`, {
      method: "POST",
      body: JSON.stringify({ department_id, notes }),
    }),

  getRankedResponders: (incidentId: string, departmentId?: string) => {
    const qs = departmentId ? `?department_id=${departmentId}` : "";
    return request<RankedResponder[]>(`/emergencies/incidents/${incidentId}/ranked-responders${qs}`);
  },

  dispatchResponder: (
    incidentId: string,
    payload: { department_id: string; worker_id: string; notes?: string }
  ) =>
    request<EmergencyIncident>(`/emergencies/incidents/${incidentId}/dispatch`, {
      method: "POST",
      body: JSON.stringify(payload),
    }),

  listResponderDispatches: (workerId?: string) => {
    const qs = workerId ? `?worker_id=${workerId}` : "";
    return request<WorkerEmergencyDispatch[]>(`/emergencies/dispatches${qs}`);
  },

  updateResponderProgress: (
    dispatchId: string,
    payload: { status: "acknowledged" | "en_route" | "on_scene" | "completed"; notes?: string }
  ) =>
    request<{ id: string; status: string; incident_id: string }>(
      `/emergencies/dispatches/${dispatchId}/progress`,
      {
        method: "POST",
        body: JSON.stringify(payload),
      }
    ),
};

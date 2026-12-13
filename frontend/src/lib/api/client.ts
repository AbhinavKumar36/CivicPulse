import { getBrowserSessionKey, supabase } from "@/lib/supabase/client";
import { getSignedEvidenceUrl, uploadBase64Evidence } from "@/lib/supabase/storage";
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

export class ApiError extends Error {
  status: number;
  constructor(message: string, status = 400) {
    super(message);
    this.status = status;
  }
}

function throwIfError(error: { message: string; code?: string } | null, fallbackStatus = 400): never {
  if (!error) throw new ApiError("Unknown error", fallbackStatus);
  const status = error.code === "42501" ? 403 : error.code === "23505" ? 409 : fallbackStatus;
  throw new ApiError(error.message, status);
}

function haversineKm(lat1: number, lon1: number, lat2: number, lon2: number): number {
  const r = 6371.0;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLon / 2) ** 2;
  return 2 * r * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

function mapIssueRow(row: any, activePersonaId?: string | null): IssueSummary {
  const supports = Array.isArray(row.issue_supports) ? row.issue_supports : [];
  const reports = Array.isArray(row.issue_reports) ? row.issue_reports : [];
  const evidence = Array.isArray(row.issue_evidence) ? row.issue_evidence : [];
  return {
    id: row.id,
    reference_code: row.reference_code,
    title: row.title,
    description: row.description,
    category_id: row.category_id,
    category_name: row.issue_categories?.name || "Unknown",
    status: row.status,
    priority: row.priority,
    priority_score: row.priority_score,
    priority_explanation: row.priority_explanation || "",
    priority_override_reason: row.priority_override_reason || "",
    latitude: row.latitude,
    longitude: row.longitude,
    location_label: row.location_label || "",
    ward_name: row.ward_name || "",
    department_id: row.department_id,
    department_name: row.departments?.name || null,
    duplicate_of_issue_id: row.duplicate_of_issue_id,
    is_anonymous: Boolean(row.is_anonymous),
    support_count: row.support_count ?? 1,
    community_support_count: supports.length,
    independent_report_count: reports.length || 1,
    supported_by_me: Boolean(activePersonaId && supports.some((s: any) => s.persona_id === activePersonaId)),
    evidence_count: evidence.length,
    created_at: row.created_at,
    updated_at: row.updated_at,
  };
}

export const civicApi = {
  getHealth: async (): Promise<HealthResponse> => {
    const { error } = await supabase.from("departments").select("id", { count: "exact", head: true });
    return {
      status: error ? "degraded" : "ok",
      database: error ? "error" : "connected",
      environment: "supabase-serverless",
      demo_mode: true,
    };
  },

  getDemoRoles: async (): Promise<DemoPersona[]> => {
    const { data, error } = await supabase
      .from("demo_personas")
      .select("*")
      .order("created_at", { ascending: true });
    if (error) throwIfError(error);
    return (data || []) as DemoPersona[];
  },

  getCurrentContext: async (): Promise<DemoContext> => {
    const { data, error } = await supabase.rpc("cp_get_demo_context", {
      p_session_key: getBrowserSessionKey(),
    });
    if (error) throwIfError(error);
    return data as DemoContext;
  },

  selectDemoRole: async (role: DemoRole): Promise<DemoContext> => {
    const { data, error } = await supabase.rpc("cp_select_demo_role", {
      p_session_key: getBrowserSessionKey(),
      p_role: role,
    });
    if (error) throwIfError(error);
    return data as DemoContext;
  },

  getDepartments: async (): Promise<Department[]> => {
    const { data, error } = await supabase.from("departments").select("*").order("name");
    if (error) throwIfError(error);
    return (data || []) as Department[];
  },

  getCategories: async (): Promise<IssueCategory[]> => {
    const { data, error } = await supabase.from("issue_categories").select("*").order("name");
    if (error) throwIfError(error);
    return (data || []) as IssueCategory[];
  },

  getStaff: async (params?: { department_id?: string; staff_role?: string }): Promise<StaffProfile[]> => {
    let q = supabase.from("staff_profiles").select("*").order("name");
    if (params?.department_id) q = q.eq("department_id", params.department_id);
    if (params?.staff_role) q = q.eq("staff_role", params.staff_role);
    const { data, error } = await q;
    if (error) throwIfError(error);
    return (data || []) as StaffProfile[];
  },

  listIssues: async (params?: {
    status?: string;
    priority?: string;
    department_id?: string;
    ward_name?: string;
    mine?: boolean;
    search?: string;
  }): Promise<IssueSummary[]> => {
    const ctx = await civicApi.getCurrentContext();
    const activePersonaId = ctx.active_persona?.id || null;

    let q = supabase
      .from("issues")
      .select("*, issue_categories(name), departments(name), issue_supports(persona_id), issue_evidence(id)")
      .order("created_at", { ascending: false });

    if (params?.status) q = q.eq("status", params.status);
    if (params?.priority) q = q.eq("priority", params.priority);
    if (params?.department_id) q = q.eq("department_id", params.department_id);
    if (params?.ward_name) q = q.ilike("ward_name", `%${params.ward_name}%`);
    if (params?.mine && activePersonaId) q = q.eq("created_by_persona_id", activePersonaId);
    if (params?.search) {
      const term = `%${params.search.trim()}%`;
      q = q.or(`title.ilike.${term},description.ilike.${term},reference_code.ilike.${term},location_label.ilike.${term}`);
    }

    const { data, error } = await q;
    if (error) throwIfError(error);
    return (data || []).map((row) => mapIssueRow(row, activePersonaId));
  },

  getIssue: async (issueId: string): Promise<IssueDetail> => {
    const ctx = await civicApi.getCurrentContext();
    const activePersonaId = ctx.active_persona?.id || null;

    const { data: row, error } = await supabase
      .from("issues")
      .select(
        "*, issue_categories(name), departments(name), issue_supports(persona_id), issue_evidence(*), issue_assignments(*, departments(name), staff_profiles(name))"
      )
      .eq("id", issueId)
      .single();
    if (error) throwIfError(error, 404);

    const { data: audits } = await supabase
      .from("audit_events")
      .select("*")
      .eq("entity_type", "issue")
      .eq("entity_id", issueId)
      .order("created_at", { ascending: false });

    const { data: sameCat } = await supabase
      .from("issues")
      .select("*, issue_categories(name), departments(name), issue_supports(persona_id), issue_evidence(id)")
      .eq("category_id", row.category_id)
      .neq("id", issueId)
      .neq("status", "duplicate")
      .limit(15);

    const duplicateCandidates = (sameCat || [])
      .filter((c: any) => haversineKm(row.latitude, row.longitude, c.latitude, c.longitude) <= 2.0)
      .slice(0, 5)
      .map((c: any) => mapIssueRow(c, activePersonaId));

    const evidenceItems = await Promise.all(
      (row.issue_evidence || []).map(async (ev: any) => ({
        ...ev,
        file_url: ev.storage_path
          ? await getSignedEvidenceUrl(ev.storage_bucket || "citizen-evidence", ev.storage_path)
          : ev.file_url,
      }))
    );

    const assignments = (row.issue_assignments || []).map((a: any) => ({
      ...a,
      department_name: a.departments?.name || null,
      worker_name: a.staff_profiles?.name || null,
    }));

    return {
      ...mapIssueRow(row, activePersonaId),
      reports: [],
      evidence_items: evidenceItems,
      assignments,
      duplicate_candidates: duplicateCandidates,
      audit_events: audits || [],
    };
  },

  createIssue: async (payload: CreateIssuePayload): Promise<IssueDetail> => {
    let uploaded: { storage_bucket: string; storage_path: string } | null = null;
    if (payload.evidence) {
      uploaded = await uploadBase64Evidence(
        "citizen-evidence",
        payload.evidence.file_name,
        payload.evidence.mime_type,
        payload.evidence.content_base64
      );
    }

    const { data, error } = await supabase.rpc("cp_submit_issue", {
      p_session_key: getBrowserSessionKey(),
      p_title: payload.title,
      p_description: payload.description,
      p_category_id: payload.category_id,
      p_latitude: payload.latitude,
      p_longitude: payload.longitude,
      p_location_label: payload.location_label,
      p_ward_name: payload.ward_name,
      p_is_anonymous: payload.is_anonymous,
      p_evidence_file_name: payload.evidence?.file_name || null,
      p_evidence_mime_type: payload.evidence?.mime_type || null,
      p_evidence_storage_bucket: uploaded?.storage_bucket || null,
      p_evidence_storage_path: uploaded?.storage_path || null,
      p_evidence_caption: payload.evidence?.caption || "",
    });
    if (error) throwIfError(error);
    return civicApi.getIssue(data.id);
  },

  supportIssue: async (issueId: string): Promise<IssueDetail> => {
    const { error } = await supabase.rpc("cp_toggle_support", {
      p_session_key: getBrowserSessionKey(),
      p_issue_id: issueId,
      p_action: "add",
    });
    if (error) throwIfError(error);
    return civicApi.getIssue(issueId);
  },

  withdrawIssueSupport: async (issueId: string): Promise<IssueDetail> => {
    const { error } = await supabase.rpc("cp_toggle_support", {
      p_session_key: getBrowserSessionKey(),
      p_issue_id: issueId,
      p_action: "withdraw",
    });
    if (error) throwIfError(error);
    return civicApi.getIssue(issueId);
  },

  triageIssue: async (
    issueId: string,
    payload: {
      priority?: IssuePriority;
      priority_override_reason?: string;
      status?: IssueStatus;
      department_id?: string;
      duplicate_of_issue_id?: string;
      notes?: string;
    }
  ): Promise<IssueDetail> => {
    const { error } = await supabase.rpc("cp_triage_issue", {
      p_session_key: getBrowserSessionKey(),
      p_issue_id: issueId,
      p_priority: payload.priority || null,
      p_priority_override_reason: payload.priority_override_reason || "",
      p_status: payload.status || null,
      p_department_id: payload.department_id || null,
      p_duplicate_of_issue_id: payload.duplicate_of_issue_id || null,
      p_notes: payload.notes || "",
    });
    if (error) throwIfError(error);
    return civicApi.getIssue(issueId);
  },

  listAssignments: async (params?: {
    department_id?: string;
    worker_id?: string;
    status?: string;
  }): Promise<AssignmentQueueItem[]> => {
    let q = supabase
      .from("issue_assignments")
      .select(
        "*, departments(name), staff_profiles(name), issues(reference_code, title, description, priority, status, location_label, latitude, longitude, issue_categories(name))"
      )
      .order("created_at", { ascending: false });

    if (params?.department_id) q = q.eq("department_id", params.department_id);
    if (params?.worker_id) q = q.eq("worker_id", params.worker_id);
    if (params?.status) q = q.eq("status", params.status);

    const { data, error } = await q;
    if (error) throwIfError(error);

    return (data || []).map((a: any) => ({
      id: a.id,
      issue_id: a.issue_id,
      department_id: a.department_id,
      department_name: a.departments?.name || null,
      worker_id: a.worker_id,
      worker_name: a.staff_profiles?.name || null,
      status: a.status,
      notes: a.notes || "",
      acknowledged_at: a.acknowledged_at,
      started_at: a.started_at,
      completed_at: a.completed_at,
      created_at: a.created_at,
      updated_at: a.updated_at,
      issue_reference_code: a.issues?.reference_code || "",
      issue_title: a.issues?.title || "",
      issue_description: a.issues?.description || "",
      issue_priority: a.issues?.priority || "medium",
      issue_status: a.issues?.status || "assigned",
      issue_location_label: a.issues?.location_label || "",
      issue_latitude: a.issues?.latitude || 0,
      issue_longitude: a.issues?.longitude || 0,
      category_name: a.issues?.issue_categories?.name || "",
    }));
  },

  assignWorker: async (
    assignmentId: string,
    payload: { worker_id: string; notes?: string }
  ): Promise<IssueAssignment> => {
    const { data, error } = await supabase.rpc("cp_assign_worker", {
      p_session_key: getBrowserSessionKey(),
      p_assignment_id: assignmentId,
      p_worker_id: payload.worker_id,
      p_notes: payload.notes || "",
    });
    if (error) throwIfError(error);
    return data as IssueAssignment;
  },

  updateWorkerProgress: async (
    assignmentId: string,
    payload: {
      status: "acknowledged" | "in_progress" | "completed";
      notes?: string;
      evidence?: EvidencePayload;
    }
  ): Promise<IssueAssignment> => {
    let uploaded: { storage_bucket: string; storage_path: string } | null = null;
    if (payload.evidence) {
      uploaded = await uploadBase64Evidence(
        "completion-evidence",
        payload.evidence.file_name,
        payload.evidence.mime_type,
        payload.evidence.content_base64
      );
    }

    const { data, error } = await supabase.rpc("cp_worker_progress", {
      p_session_key: getBrowserSessionKey(),
      p_assignment_id: assignmentId,
      p_status: payload.status,
      p_notes: payload.notes || "",
      p_evidence_file_name: payload.evidence?.file_name || null,
      p_evidence_mime_type: payload.evidence?.mime_type || null,
      p_evidence_storage_bucket: uploaded?.storage_bucket || null,
      p_evidence_storage_path: uploaded?.storage_path || null,
      p_evidence_caption: payload.evidence?.caption || "Field completion evidence",
    });
    if (error) throwIfError(error);
    return data as IssueAssignment;
  },

  listNotifications: async (role?: string): Promise<NotificationItem[]> => {
    let q = supabase.from("notifications").select("*").order("created_at", { ascending: false }).limit(50);
    if (role) q = q.eq("recipient_role", role);
    const { data, error } = await q;
    if (error) throwIfError(error);
    return (data || []) as NotificationItem[];
  },

  markNotificationRead: async (notificationId: string): Promise<NotificationItem> => {
    const { data, error } = await supabase
      .from("notifications")
      .update({ is_read: true })
      .eq("id", notificationId)
      .select("*")
      .single();
    if (error) throwIfError(error);
    return data as NotificationItem;
  },

  getWards: async (): Promise<WardInfo[]> => {
    const { data, error } = await supabase
      .from("wards")
      .select("wardno, municipalzone, population, center_latitude, center_longitude")
      .order("wardno");
    if (error) throwIfError(error);
    return (data || []) as WardInfo[];
  },

  getWardsGeoJson: async (): Promise<GeoJSON.FeatureCollection> => {
    const { data, error } = await supabase
      .from("wards")
      .select("wardno, municipalzone, population, center_latitude, center_longitude, geometry_geojson");
    if (error) throwIfError(error);
    return {
      type: "FeatureCollection",
      features: (data || []).map((w: any) => ({
        type: "Feature",
        geometry: w.geometry_geojson,
        properties: {
          wardno: w.wardno,
          municipalzone: w.municipalzone,
          totalwardpopulation: w.population,
          latitudei: w.center_latitude,
          longitudei: w.center_longitude,
        },
      })),
    };
  },

  getHotspots: async (radiusKm = 1.2): Promise<Hotspot[]> => {
    const { data, error } = await supabase.rpc("cp_compute_hotspots", { p_radius_km: radiusKm });
    if (error) throwIfError(error);
    return (data || []) as Hotspot[];
  },

  getIssuePriorityAnalysis: async (issueId: string): Promise<PriorityAnalysis> => {
    const issue = await civicApi.getIssue(issueId);
    const { data, error } = await supabase.rpc("cp_compute_priority", {
      p_category_id: issue.category_id,
      p_title: issue.title,
      p_description: issue.description,
      p_lat: issue.latitude,
      p_lng: issue.longitude,
      p_support_count: issue.support_count,
      p_evidence_count: issue.evidence_count,
      p_exclude_issue_id: issue.id,
    });
    if (error) throwIfError(error);
    return data as PriorityAnalysis;
  },

  getEmergencyCategories: async (): Promise<EmergencyCategory[]> => {
    const { data, error } = await supabase.from("emergency_categories").select("*").order("name");
    if (error) throwIfError(error);
    return (data || []) as EmergencyCategory[];
  },

  listEmergencyReports: async (): Promise<EmergencyReport[]> => {
    const { data, error } = await supabase
      .from("emergency_reports")
      .select("*, emergency_categories(name)")
      .order("created_at", { ascending: false });
    if (error) throwIfError(error);
    return (data || []).map((r: any) => ({
      ...r,
      category_name: r.emergency_categories?.name || "Unknown",
    }));
  },

  submitEmergencyReport: async (payload: CreateIssuePayload): Promise<EmergencyReport> => {
    let uploaded: { storage_bucket: string; storage_path: string } | null = null;
    if (payload.evidence) {
      uploaded = await uploadBase64Evidence(
        "emergency-evidence",
        payload.evidence.file_name,
        payload.evidence.mime_type,
        payload.evidence.content_base64
      );
    }

    const { data, error } = await supabase.rpc("cp_submit_emergency", {
      p_session_key: getBrowserSessionKey(),
      p_title: payload.title,
      p_description: payload.description,
      p_category_id: payload.category_id,
      p_latitude: payload.latitude,
      p_longitude: payload.longitude,
      p_location_label: payload.location_label,
      p_ward_name: payload.ward_name,
      p_is_anonymous: payload.is_anonymous,
      p_evidence_storage_bucket: uploaded?.storage_bucket || "emergency-evidence",
      p_evidence_storage_path: uploaded?.storage_path || "",
    });
    if (error) throwIfError(error);
    return data as EmergencyReport;
  },

  reviewEmergencyReport: async (
    reportId: string,
    payload: { decision: "verify" | "reject"; severity?: "high" | "critical" | "catastrophic"; notes?: string }
  ): Promise<{ report: EmergencyReport; incident: EmergencyIncident | null }> => {
    const { data, error } = await supabase.rpc("cp_review_emergency", {
      p_session_key: getBrowserSessionKey(),
      p_report_id: reportId,
      p_decision: payload.decision,
      p_severity: payload.severity || "critical",
      p_notes: payload.notes || "",
    });
    if (error) throwIfError(error);
    const inc = data.incident ? await civicApi.getEmergencyIncident(data.incident.id) : null;
    return { report: data.report as EmergencyReport, incident: inc };
  },

  listEmergencyIncidents: async (): Promise<EmergencyIncident[]> => {
    const { data, error } = await supabase
      .from("emergency_incidents")
      .select(
        "*, emergency_categories(name), sos_activations(*), department_acknowledgements(*, departments(name)), responder_dispatches(*, departments(name), staff_profiles(name)), emergency_event_history(*)"
      )
      .order("created_at", { ascending: false });
    if (error) throwIfError(error);
    return (data || []).map((inc: any) => ({
      ...inc,
      category_name: inc.emergency_categories?.name || "Unknown",
      active_sos: (inc.sos_activations || []).find((s: any) => s.is_active) || null,
      acknowledgements: (inc.department_acknowledgements || []).map((a: any) => ({
        ...a,
        department_name: a.departments?.name || "",
      })),
      dispatches: (inc.responder_dispatches || []).map((d: any) => ({
        ...d,
        department_name: d.departments?.name || "",
        worker_name: d.staff_profiles?.name || "",
      })),
      event_history: (inc.emergency_event_history || []).sort(
        (a: any, b: any) => new Date(b.created_at).getTime() - new Date(a.created_at).getTime()
      ),
    }));
  },

  getEmergencyIncident: async (incidentId: string): Promise<EmergencyIncident> => {
    const all = await civicApi.listEmergencyIncidents();
    const found = all.find((i) => i.id === incidentId);
    if (!found) throw new ApiError("Emergency incident not found.", 404);
    return found;
  },

  activateSos: async (incidentId: string, reason: string): Promise<EmergencyIncident> => {
    const { error } = await supabase.rpc("cp_activate_sos", {
      p_session_key: getBrowserSessionKey(),
      p_incident_id: incidentId,
      p_reason: reason,
    });
    if (error) throwIfError(error);
    return civicApi.getEmergencyIncident(incidentId);
  },

  endSos: async (incidentId: string, reason: string): Promise<EmergencyIncident> => {
    const { error } = await supabase.rpc("cp_end_sos", {
      p_session_key: getBrowserSessionKey(),
      p_incident_id: incidentId,
      p_reason: reason,
    });
    if (error) throwIfError(error);
    return civicApi.getEmergencyIncident(incidentId);
  },

  closeIncident: async (incidentId: string, reason: string): Promise<EmergencyIncident> => {
    const { error } = await supabase.rpc("cp_close_incident", {
      p_session_key: getBrowserSessionKey(),
      p_incident_id: incidentId,
      p_reason: reason,
    });
    if (error) throwIfError(error);
    return civicApi.getEmergencyIncident(incidentId);
  },

  acknowledgeDepartmentIncident: async (
    incidentId: string,
    department_id: string,
    notes = ""
  ): Promise<EmergencyIncident> => {
    const { error } = await supabase.rpc("cp_acknowledge_emergency", {
      p_session_key: getBrowserSessionKey(),
      p_incident_id: incidentId,
      p_department_id: department_id,
      p_notes: notes,
    });
    if (error) throwIfError(error);
    return civicApi.getEmergencyIncident(incidentId);
  },

  getRankedResponders: async (incidentId: string, departmentId?: string): Promise<RankedResponder[]> => {
    const { data, error } = await supabase.rpc("cp_rank_responders", {
      p_incident_id: incidentId,
      p_department_id: departmentId || null,
    });
    if (error) throwIfError(error);
    return (data || []) as RankedResponder[];
  },

  dispatchResponder: async (
    incidentId: string,
    payload: { department_id: string; worker_id: string; notes?: string }
  ): Promise<EmergencyIncident> => {
    const { error } = await supabase.rpc("cp_dispatch_responder", {
      p_session_key: getBrowserSessionKey(),
      p_incident_id: incidentId,
      p_department_id: payload.department_id,
      p_worker_id: payload.worker_id,
      p_notes: payload.notes || "",
    });
    if (error) throwIfError(error);
    return civicApi.getEmergencyIncident(incidentId);
  },

  listResponderDispatches: async (workerId?: string): Promise<WorkerEmergencyDispatch[]> => {
    let q = supabase
      .from("responder_dispatches")
      .select(
        "*, departments(name), staff_profiles(name), emergency_incidents(reference_code, title, severity, status, location_label, latitude, longitude, emergency_categories(name))"
      )
      .order("created_at", { ascending: false });
    if (workerId) q = q.eq("worker_id", workerId);

    const { data, error } = await q;
    if (error) throwIfError(error);
    return (data || []).map((d: any) => ({
      id: d.id,
      incident_id: d.incident_id,
      incident_reference_code: d.emergency_incidents?.reference_code || "",
      incident_title: d.emergency_incidents?.title || "",
      incident_severity: d.emergency_incidents?.severity || "high",
      incident_status: d.emergency_incidents?.status || "open",
      incident_location_label: d.emergency_incidents?.location_label || "",
      incident_latitude: d.emergency_incidents?.latitude || 0,
      incident_longitude: d.emergency_incidents?.longitude || 0,
      category_name: d.emergency_incidents?.emergency_categories?.name || "",
      department_id: d.department_id,
      department_name: d.departments?.name || "",
      worker_id: d.worker_id,
      worker_name: d.staff_profiles?.name || "",
      status: d.status,
      match_score: d.match_score,
      notes: d.notes || "",
      created_at: d.created_at,
    }));
  },

  updateResponderProgress: async (
    dispatchId: string,
    payload: { status: "acknowledged" | "en_route" | "on_scene" | "completed"; notes?: string }
  ): Promise<{ id: string; status: string; incident_id: string }> => {
    const { data, error } = await supabase.rpc("cp_responder_progress", {
      p_session_key: getBrowserSessionKey(),
      p_dispatch_id: dispatchId,
      p_status: payload.status,
      p_notes: payload.notes || "",
    });
    if (error) throwIfError(error);
    return { id: data.id, status: data.status, incident_id: data.incident_id };
  },
};

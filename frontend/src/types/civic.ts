export type DemoRole = "citizen" | "operator" | "department_head" | "worker";

export type IssueStatus =
  | "reported"
  | "triaged"
  | "assigned"
  | "acknowledged"
  | "in_progress"
  | "resolved"
  | "closed"
  | "duplicate";

export type IssuePriority = "low" | "medium" | "high" | "critical";

export interface HealthResponse {
  status: string;
  database: string;
  environment: string;
  demo_mode: boolean;
}

export interface DemoPersona {
  id: string;
  role: DemoRole;
  display_name: string;
  handle: string;
  department_id: string | null;
  ward_name: string | null;
  is_demo_seed: boolean;
}

export interface DemoContext {
  demo_mode: boolean;
  kyc_adapter: string;
  active_persona: DemoPersona | null;
}

export interface Department {
  id: string;
  code: string;
  name: string;
  description: string;
  is_demo_seed: boolean;
}

export interface IssueCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  default_department_id: string | null;
  default_priority: IssuePriority;
  is_demo_seed: boolean;
}

export interface StaffProfile {
  id: string;
  persona_id: string | null;
  department_id: string;
  name: string;
  staff_role: "head" | "worker";
  designation: string;
  is_available: boolean;
  is_demo_seed: boolean;
}

export interface IssueEvidence {
  id: string;
  issue_id: string;
  evidence_type: string;
  file_name: string;
  mime_type: string;
  file_url: string;
  caption: string;
  created_at: string;
}

export interface IssueAssignment {
  id: string;
  issue_id: string;
  department_id: string;
  department_name: string | null;
  worker_id: string | null;
  worker_name: string | null;
  status: "assigned" | "acknowledged" | "in_progress" | "completed";
  notes: string;
  acknowledged_at: string | null;
  started_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface AssignmentQueueItem extends IssueAssignment {
  issue_reference_code: string;
  issue_title: string;
  issue_description: string;
  issue_priority: IssuePriority;
  issue_status: IssueStatus;
  issue_location_label: string;
  issue_latitude: number;
  issue_longitude: number;
  category_name: string;
}

export interface AuditEvent {
  id: string;
  entity_type: string;
  entity_id: string;
  action: string;
  actor_role: string;
  summary: string;
  created_at: string;
}

export interface IssueSummary {
  id: string;
  reference_code: string;
  title: string;
  description: string;
  category_id: string;
  category_name: string;
  status: IssueStatus;
  priority: IssuePriority;
  priority_score?: number | null;
  priority_explanation?: string;
  priority_override_reason?: string;
  latitude: number;
  longitude: number;
  location_label: string;
  ward_name: string;
  department_id: string | null;
  department_name: string | null;
  duplicate_of_issue_id: string | null;
  is_anonymous: boolean;
  support_count: number;
  community_support_count?: number;
  independent_report_count?: number;
  supported_by_me?: boolean;
  evidence_count: number;
  created_at: string;
  updated_at: string;
}

export interface IssueDetail extends IssueSummary {
  reports: Array<{
    id: string;
    issue_id: string;
    is_anonymous: boolean;
    description: string;
    latitude: number;
    longitude: number;
    location_label: string;
    created_at: string;
  }>;
  evidence_items: IssueEvidence[];
  assignments: IssueAssignment[];
  duplicate_candidates: IssueSummary[];
  audit_events: AuditEvent[];
}

export interface NotificationItem {
  id: string;
  recipient_persona_id: string | null;
  recipient_role: string | null;
  title: string;
  message: string;
  issue_id: string | null;
  is_read: boolean;
  created_at: string;
}

export interface EvidencePayload {
  file_name: string;
  mime_type: string;
  content_base64: string;
  caption?: string;
  evidence_type?: "citizen_report" | "completion_proof" | "operator_note";
}

export interface CreateIssuePayload {
  title: string;
  description: string;
  category_id: string;
  latitude: number;
  longitude: number;
  location_label: string;
  ward_name: string;
  is_anonymous: boolean;
  evidence?: EvidencePayload;
}

// --- Sprint 2: Intelligence & Emergency SOS Types ---

export interface Hotspot {
  hotspot_id: string;
  center_latitude: number;
  center_longitude: number;
  distinct_issues: number;
  independent_reports: number;
  categories: string[];
  average_priority: IssuePriority;
  average_priority_score: number;
  recurrence_level: string;
  issue_ids: string[];
  location_sample: string;
}

export interface PriorityAnalysis {
  priority: IssuePriority;
  score: number;
  factors: Record<string, { raw: number; weight: number; contribution: number }>;
  explanation: string;
}

export interface EmergencyCategory {
  id: string;
  code: string;
  name: string;
  description: string;
  default_severity: string;
  required_skills_csv: string;
  is_demo_seed: boolean;
}

export interface EmergencyReport {
  id: string;
  reference_code: string;
  category_id: string;
  category_name: string;
  is_anonymous: boolean;
  title: string;
  description: string;
  latitude: number;
  longitude: number;
  location_label: string;
  ward_name: string;
  evidence_url: string;
  status: string;
  incident_id: string | null;
  operator_notes: string;
  created_at: string;
  updated_at: string;
}

export interface SosActivation {
  id: string;
  incident_id: string;
  is_active: boolean;
  activation_reason: string;
  end_reason: string;
  activated_at: string;
  ended_at: string | null;
}

export interface DepartmentAcknowledgement {
  id: string;
  incident_id: string;
  department_id: string;
  department_name: string;
  status: string;
  notes: string;
  acknowledged_at: string | null;
  created_at: string;
}

export interface ResponderDispatch {
  id: string;
  incident_id: string;
  department_id: string;
  department_name: string;
  worker_id: string;
  worker_name: string;
  status: string;
  match_score: number;
  notes: string;
  acknowledged_at: string | null;
  arrived_at: string | null;
  completed_at: string | null;
  created_at: string;
  updated_at: string;
}

export interface EmergencyEvent {
  id: string;
  incident_id: string | null;
  report_id: string | null;
  action: string;
  actor_role: string;
  summary: string;
  created_at: string;
}

export interface EmergencyIncident {
  id: string;
  reference_code: string;
  title: string;
  description: string;
  category_id: string;
  category_name: string;
  severity: "high" | "critical" | "catastrophic";
  status: "open" | "sos_active" | "broadcast_ended" | "resolved" | "closed";
  latitude: number;
  longitude: number;
  location_label: string;
  ward_name: string;
  closed_at: string | null;
  created_at: string;
  updated_at: string;
  active_sos: SosActivation | null;
  acknowledgements: DepartmentAcknowledgement[];
  dispatches: ResponderDispatch[];
  event_history: EmergencyEvent[];
}

export interface RankedResponder {
  worker_id: string;
  worker_name: string;
  department_id: string;
  department_name: string;
  designation: string;
  is_available: boolean;
  skills: string[];
  matched_skills: string[];
  distance_km: number;
  active_workload: number;
  match_score: number;
  base_location_label: string;
  location_is_simulated: boolean;
}

export interface WorkerEmergencyDispatch {
  id: string;
  incident_id: string;
  incident_reference_code: string;
  incident_title: string;
  incident_severity: string;
  incident_status: string;
  incident_location_label: string;
  incident_latitude: number;
  incident_longitude: number;
  category_name: string;
  department_id: string;
  department_name: string;
  worker_id: string;
  worker_name: string;
  status: string;
  match_score: number;
  notes: string;
  created_at: string;
}

export interface WardInfo {
  wardno: string;
  municipalzone: string;
  population: number;
  center_latitude: number;
  center_longitude: number;
}

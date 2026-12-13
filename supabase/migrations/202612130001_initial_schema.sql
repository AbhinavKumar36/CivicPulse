-- CivicPulse / CivicLens — Supabase PostgreSQL Initial Schema
-- Preserves all Sprint 1-4 entities + full geographic/workforce/intelligence domain

CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Organization & Geography
CREATE TABLE IF NOT EXISTS public.departments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.administrative_areas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(40) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  area_type VARCHAR(40) NOT NULL DEFAULT 'municipal_zone',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.wards (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  wardno VARCHAR(20) NOT NULL UNIQUE,
  municipalzone VARCHAR(80) NOT NULL DEFAULT '',
  administrative_area_id UUID REFERENCES public.administrative_areas(id) ON DELETE SET NULL,
  population INTEGER NOT NULL DEFAULT 0,
  center_latitude DOUBLE PRECISION NOT NULL DEFAULT 20.2961,
  center_longitude DOUBLE PRECISION NOT NULL DEFAULT 85.8245,
  geometry_geojson JSONB NOT NULL,
  is_demo_seed BOOLEAN NOT NULL DEFAULT TRUE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. Identity & Demo Access
CREATE TABLE IF NOT EXISTS public.demo_personas (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  role VARCHAR(30) NOT NULL CHECK (role IN ('citizen', 'operator', 'department_head', 'worker')),
  display_name VARCHAR(100) NOT NULL,
  handle VARCHAR(60) NOT NULL UNIQUE,
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  ward_name VARCHAR(80),
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_demo_personas_role ON public.demo_personas(role);

CREATE TABLE IF NOT EXISTS public.demo_sessions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  session_key VARCHAR(128) NOT NULL UNIQUE,
  active_persona_id UUID NOT NULL REFERENCES public.demo_personas(id) ON DELETE RESTRICT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.citizen_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_id UUID UNIQUE REFERENCES public.demo_personas(id) ON DELETE CASCADE,
  ward_id UUID REFERENCES public.wards(id) ON DELETE SET NULL,
  kyc_status VARCHAR(30) NOT NULL DEFAULT 'mock_demo_only',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.staff_profiles (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  name VARCHAR(100) NOT NULL,
  staff_role VARCHAR(30) NOT NULL CHECK (staff_role IN ('head', 'worker')),
  designation VARCHAR(100) NOT NULL DEFAULT '',
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  skills_csv VARCHAR(255) NOT NULL DEFAULT '',
  base_latitude DOUBLE PRECISION,
  base_longitude DOUBLE PRECISION,
  base_location_label VARCHAR(120) NOT NULL DEFAULT '',
  is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_staff_profiles_dept_role ON public.staff_profiles(department_id, staff_role);

CREATE TABLE IF NOT EXISTS public.teams (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  name VARCHAR(100) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.team_members (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  team_id UUID NOT NULL REFERENCES public.teams(id) ON DELETE CASCADE,
  staff_id UUID NOT NULL REFERENCES public.staff_profiles(id) ON DELETE CASCADE,
  UNIQUE (team_id, staff_id)
);

CREATE TABLE IF NOT EXISTS public.worker_skills (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL REFERENCES public.staff_profiles(id) ON DELETE CASCADE,
  skill_code VARCHAR(60) NOT NULL,
  UNIQUE (staff_id, skill_code)
);

CREATE TABLE IF NOT EXISTS public.worker_availability (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  staff_id UUID NOT NULL UNIQUE REFERENCES public.staff_profiles(id) ON DELETE CASCADE,
  is_available BOOLEAN NOT NULL DEFAULT TRUE,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Civic Issue Domain
CREATE TABLE IF NOT EXISTS public.issue_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(100) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  default_department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  default_priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (default_priority IN ('low', 'medium', 'high', 'critical')),
  is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.issues (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code VARCHAR(30) NOT NULL UNIQUE,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public.issue_categories(id) ON DELETE RESTRICT,
  status VARCHAR(30) NOT NULL DEFAULT 'reported' CHECK (status IN ('reported', 'triaged', 'assigned', 'acknowledged', 'in_progress', 'resolved', 'closed', 'duplicate')),
  priority VARCHAR(20) NOT NULL DEFAULT 'medium' CHECK (priority IN ('low', 'medium', 'high', 'critical')),
  priority_score DOUBLE PRECISION,
  priority_explanation TEXT NOT NULL DEFAULT '',
  priority_factors_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  priority_override_reason TEXT NOT NULL DEFAULT '',
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location_label VARCHAR(200) NOT NULL DEFAULT '',
  ward_name VARCHAR(80) NOT NULL DEFAULT '',
  department_id UUID REFERENCES public.departments(id) ON DELETE SET NULL,
  duplicate_of_issue_id UUID REFERENCES public.issues(id) ON DELETE SET NULL,
  created_by_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  support_count INTEGER NOT NULL DEFAULT 1,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_issues_status ON public.issues(status);
CREATE INDEX IF NOT EXISTS ix_issues_priority ON public.issues(priority);
CREATE INDEX IF NOT EXISTS ix_issues_lat_lng ON public.issues(latitude, longitude);
CREATE INDEX IF NOT EXISTS ix_issues_created_at ON public.issues(created_at DESC);

CREATE TABLE IF NOT EXISTS public.issue_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE RESTRICT,
  reporter_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  description TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location_label VARCHAR(200) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_issue_reports_issue_id ON public.issue_reports(issue_id);

CREATE TABLE IF NOT EXISTS public.issue_supports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE RESTRICT,
  persona_id UUID NOT NULL REFERENCES public.demo_personas(id) ON DELETE RESTRICT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (issue_id, persona_id)
);

CREATE TABLE IF NOT EXISTS public.issue_evidence (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE RESTRICT,
  uploaded_by_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  evidence_type VARCHAR(30) NOT NULL DEFAULT 'citizen_report' CHECK (evidence_type IN ('citizen_report', 'completion_proof', 'operator_note')),
  file_name VARCHAR(255) NOT NULL,
  mime_type VARCHAR(100) NOT NULL,
  storage_bucket VARCHAR(80) NOT NULL DEFAULT 'citizen-evidence',
  storage_path VARCHAR(500) NOT NULL DEFAULT '',
  file_url VARCHAR(500) NOT NULL DEFAULT '',
  caption VARCHAR(255) NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_issue_evidence_issue_id ON public.issue_evidence(issue_id);

CREATE TABLE IF NOT EXISTS public.issue_assignments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE RESTRICT,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  assigned_by_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  worker_id UUID REFERENCES public.staff_profiles(id) ON DELETE SET NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'assigned' CHECK (status IN ('assigned', 'acknowledged', 'in_progress', 'completed')),
  notes TEXT NOT NULL DEFAULT '',
  acknowledged_at TIMESTAMPTZ,
  started_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (issue_id, department_id)
);

CREATE INDEX IF NOT EXISTS ix_issue_assignments_dept_worker ON public.issue_assignments(department_id, worker_id);

-- 4. Intelligence Assessments & Snapshots
CREATE TABLE IF NOT EXISTS public.priority_assessments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  issue_id UUID NOT NULL REFERENCES public.issues(id) ON DELETE RESTRICT,
  priority VARCHAR(20) NOT NULL,
  score DOUBLE PRECISION NOT NULL,
  factors_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  explanation TEXT NOT NULL,
  assessed_by VARCHAR(30) NOT NULL DEFAULT 'engine',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.hotspot_snapshots (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  hotspot_code VARCHAR(40) NOT NULL,
  center_latitude DOUBLE PRECISION NOT NULL,
  center_longitude DOUBLE PRECISION NOT NULL,
  distinct_issues INTEGER NOT NULL,
  independent_reports INTEGER NOT NULL,
  average_priority VARCHAR(20) NOT NULL,
  average_priority_score DOUBLE PRECISION NOT NULL,
  categories_json JSONB NOT NULL DEFAULT '[]'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 5. Notifications & Audit
CREATE TABLE IF NOT EXISTS public.notifications (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  recipient_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  recipient_role VARCHAR(30),
  title VARCHAR(160) NOT NULL,
  message TEXT NOT NULL,
  issue_id UUID REFERENCES public.issues(id) ON DELETE SET NULL,
  is_read BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_notifications_role_created ON public.notifications(recipient_role, created_at DESC);

CREATE TABLE IF NOT EXISTS public.notification_deliveries (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id UUID NOT NULL REFERENCES public.notifications(id) ON DELETE CASCADE,
  channel VARCHAR(30) NOT NULL DEFAULT 'supabase_realtime',
  delivered_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.audit_events (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type VARCHAR(50) NOT NULL,
  entity_id UUID NOT NULL,
  action VARCHAR(60) NOT NULL,
  actor_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  actor_role VARCHAR(30) NOT NULL DEFAULT 'system',
  summary VARCHAR(255) NOT NULL,
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_audit_events_entity ON public.audit_events(entity_type, entity_id, created_at DESC);

-- 6. Emergency & SOS Coordination
CREATE TABLE IF NOT EXISTS public.emergency_categories (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  code VARCHAR(50) NOT NULL UNIQUE,
  name VARCHAR(120) NOT NULL,
  description TEXT NOT NULL DEFAULT '',
  default_severity VARCHAR(20) NOT NULL DEFAULT 'high' CHECK (default_severity IN ('high', 'critical', 'catastrophic')),
  required_skills_csv VARCHAR(255) NOT NULL DEFAULT '',
  is_demo_seed BOOLEAN NOT NULL DEFAULT FALSE,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.emergency_incidents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code VARCHAR(30) NOT NULL UNIQUE,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  category_id UUID NOT NULL REFERENCES public.emergency_categories(id) ON DELETE RESTRICT,
  severity VARCHAR(20) NOT NULL DEFAULT 'high' CHECK (severity IN ('high', 'critical', 'catastrophic')),
  status VARCHAR(30) NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'sos_active', 'broadcast_ended', 'resolved', 'closed')),
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location_label VARCHAR(200) NOT NULL DEFAULT '',
  ward_name VARCHAR(80) NOT NULL DEFAULT '',
  created_by_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  closed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.emergency_reports (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  reference_code VARCHAR(30) NOT NULL UNIQUE,
  category_id UUID NOT NULL REFERENCES public.emergency_categories(id) ON DELETE RESTRICT,
  reporter_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  is_anonymous BOOLEAN NOT NULL DEFAULT FALSE,
  title VARCHAR(160) NOT NULL,
  description TEXT NOT NULL,
  latitude DOUBLE PRECISION NOT NULL,
  longitude DOUBLE PRECISION NOT NULL,
  location_label VARCHAR(200) NOT NULL DEFAULT '',
  ward_name VARCHAR(80) NOT NULL DEFAULT '',
  storage_bucket VARCHAR(80) NOT NULL DEFAULT 'emergency-evidence',
  storage_path VARCHAR(500) NOT NULL DEFAULT '',
  evidence_url VARCHAR(500) NOT NULL DEFAULT '',
  status VARCHAR(30) NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted', 'verified', 'rejected', 'linked_to_incident')),
  incident_id UUID REFERENCES public.emergency_incidents(id) ON DELETE SET NULL,
  operator_notes TEXT NOT NULL DEFAULT '',
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE TABLE IF NOT EXISTS public.sos_activations (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.emergency_incidents(id) ON DELETE RESTRICT,
  activated_by_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  ended_by_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  activation_reason TEXT NOT NULL DEFAULT '',
  end_reason TEXT NOT NULL DEFAULT '',
  activated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  ended_at TIMESTAMPTZ
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_sos_active_incident
  ON public.sos_activations (incident_id)
  WHERE is_active = TRUE;

CREATE TABLE IF NOT EXISTS public.department_acknowledgements (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.emergency_incidents(id) ON DELETE RESTRICT,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  acknowledged_by_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'acknowledged')),
  notes TEXT NOT NULL DEFAULT '',
  acknowledged_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (incident_id, department_id)
);

CREATE TABLE IF NOT EXISTS public.responder_dispatches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID NOT NULL REFERENCES public.emergency_incidents(id) ON DELETE RESTRICT,
  department_id UUID NOT NULL REFERENCES public.departments(id) ON DELETE RESTRICT,
  worker_id UUID NOT NULL REFERENCES public.staff_profiles(id) ON DELETE RESTRICT,
  assigned_by_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  status VARCHAR(30) NOT NULL DEFAULT 'dispatched' CHECK (status IN ('dispatched', 'acknowledged', 'en_route', 'on_scene', 'completed')),
  match_score DOUBLE PRECISION NOT NULL DEFAULT 0.0,
  notes TEXT NOT NULL DEFAULT '',
  acknowledged_at TIMESTAMPTZ,
  arrived_at TIMESTAMPTZ,
  completed_at TIMESTAMPTZ,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_active_responder_dispatch
  ON public.responder_dispatches (incident_id, worker_id)
  WHERE status IN ('dispatched', 'acknowledged', 'en_route', 'on_scene');

CREATE TABLE IF NOT EXISTS public.emergency_event_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  incident_id UUID REFERENCES public.emergency_incidents(id) ON DELETE RESTRICT,
  report_id UUID REFERENCES public.emergency_reports(id) ON DELETE RESTRICT,
  action VARCHAR(60) NOT NULL,
  actor_persona_id UUID REFERENCES public.demo_personas(id) ON DELETE SET NULL,
  actor_role VARCHAR(30) NOT NULL DEFAULT 'system',
  summary VARCHAR(255) NOT NULL,
  details_json JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS ix_emergency_history_incident ON public.emergency_event_history(incident_id, created_at DESC);

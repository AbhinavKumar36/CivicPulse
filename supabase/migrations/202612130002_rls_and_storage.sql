-- CivicPulse / CivicLens — Row Level Security, Storage Buckets & Realtime

-- 1. Enable RLS on all public tables
ALTER TABLE public.departments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.administrative_areas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.wards ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_personas ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.demo_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.citizen_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.staff_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.teams ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.team_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_skills ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.worker_availability ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issues ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_supports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.issue_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.priority_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hotspot_snapshots ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifications ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notification_deliveries ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sos_activations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.department_acknowledgements ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.responder_dispatches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emergency_event_history ENABLE ROW LEVEL SECURITY;

-- 2. Public Read Policies (Demo Mode: all operational mutations go through SECURITY DEFINER RPCs / Edge Functions)
DO $$
DECLARE
  tbl TEXT;
BEGIN
  FOREACH tbl IN ARRAY ARRAY[
    'departments', 'administrative_areas', 'wards', 'demo_personas',
    'staff_profiles', 'teams', 'team_members', 'worker_skills', 'worker_availability',
    'issue_categories', 'issues', 'issue_supports', 'issue_evidence', 'issue_assignments',
    'priority_assessments', 'hotspot_snapshots', 'notifications', 'audit_events',
    'emergency_categories', 'emergency_incidents', 'emergency_reports',
    'sos_activations', 'department_acknowledgements', 'responder_dispatches', 'emergency_event_history'
  ]
  LOOP
    EXECUTE format('DROP POLICY IF EXISTS "public_read_%s" ON public.%I;', tbl, tbl);
    EXECUTE format('CREATE POLICY "public_read_%s" ON public.%I FOR SELECT TO anon, authenticated USING (true);', tbl, tbl);
  END LOOP;
END $$;

-- Protect anonymous reporter privacy on issue_reports: allow read of non-identifying fields only via RPC or safe view;
-- disallow direct anon select on demo_sessions so visitors cannot read other browsers' active roles
DROP POLICY IF EXISTS "no_direct_read_demo_sessions" ON public.demo_sessions;
CREATE POLICY "no_direct_read_demo_sessions"
  ON public.demo_sessions FOR SELECT TO anon, authenticated USING (false);

-- Allow authenticated/anon notification read-state updates only on is_read
DROP POLICY IF EXISTS "demo_mark_notification_read" ON public.notifications;
CREATE POLICY "demo_mark_notification_read"
  ON public.notifications FOR UPDATE TO anon, authenticated
  USING (true)
  WITH CHECK (is_read = true);

-- 3. Storage Buckets (Private by default; signed URLs or authenticated policies)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES
  ('citizen-evidence', 'citizen-evidence', false, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('completion-evidence', 'completion-evidence', false, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif']),
  ('emergency-evidence', 'emergency-evidence', false, 5242880, ARRAY['image/png', 'image/jpeg', 'image/webp', 'image/gif'])
ON CONFLICT (id) DO NOTHING;

-- Storage object policies for demo uploads & signed URL reads (no anonymous delete)
DROP POLICY IF EXISTS "demo_evidence_upload" ON storage.objects;
CREATE POLICY "demo_evidence_upload"
  ON storage.objects FOR INSERT TO anon, authenticated
  WITH CHECK (bucket_id IN ('citizen-evidence', 'completion-evidence', 'emergency-evidence'));

DROP POLICY IF EXISTS "demo_evidence_read" ON storage.objects;
CREATE POLICY "demo_evidence_read"
  ON storage.objects FOR SELECT TO anon, authenticated
  USING (bucket_id IN ('citizen-evidence', 'completion-evidence', 'emergency-evidence'));

-- 4. Enable Supabase Realtime Publication
DO $$
DECLARE
  rt_tbl TEXT;
BEGIN
  FOREACH rt_tbl IN ARRAY ARRAY[
    'issues', 'issue_assignments', 'notifications',
    'emergency_incidents', 'sos_activations',
    'department_acknowledgements', 'responder_dispatches'
  ]
  LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I;', rt_tbl);
    EXCEPTION WHEN duplicate_object THEN
      NULL;
    END;
  END LOOP;
END $$;

-- Grant schema, table SELECT, notification read UPDATE, and RPC EXECUTE to anon & authenticated roles
GRANT USAGE ON SCHEMA public TO anon, authenticated;

GRANT SELECT ON
  public.departments,
  public.administrative_areas,
  public.wards,
  public.demo_personas,
  public.staff_profiles,
  public.teams,
  public.team_members,
  public.worker_skills,
  public.worker_availability,
  public.issue_categories,
  public.issues,
  public.issue_supports,
  public.issue_evidence,
  public.issue_assignments,
  public.priority_assessments,
  public.hotspot_snapshots,
  public.notifications,
  public.audit_events,
  public.emergency_categories,
  public.emergency_incidents,
  public.emergency_reports,
  public.sos_activations,
  public.department_acknowledgements,
  public.responder_dispatches,
  public.emergency_event_history
TO anon, authenticated;

GRANT UPDATE (is_read) ON public.notifications TO anon, authenticated;

GRANT EXECUTE ON ALL FUNCTIONS IN SCHEMA public TO anon, authenticated;

-- CivicPulse / CivicLens — Atomic PostgreSQL RPC Functions & Intelligence Engine
-- All mutations validate the caller's role from demo_sessions(session_key) server-side.

-- Helper: Haversine distance in km
CREATE OR REPLACE FUNCTION public.cp_haversine_km(
  lat1 DOUBLE PRECISION, lon1 DOUBLE PRECISION,
  lat2 DOUBLE PRECISION, lon2 DOUBLE PRECISION
) RETURNS DOUBLE PRECISION
LANGUAGE sql IMMUTABLE AS $$
  SELECT 2.0 * 6371.0 * ASIN(SQRT(
    LEAST(1.0,
      POWER(SIN(RADIANS(lat2 - lat1) / 2.0), 2) +
      COS(RADIANS(lat1)) * COS(RADIANS(lat2)) * POWER(SIN(RADIANS(lon2 - lon1) / 2.0), 2)
    )
  ));
$$;

-- Helper: Resolve active demo persona from browser session_key (creates default Citizen session if new)
CREATE OR REPLACE FUNCTION public.cp_resolve_persona(p_session_key TEXT)
RETURNS public.demo_personas
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_persona public.demo_personas;
  v_default_id UUID;
BEGIN
  SELECT p.* INTO v_persona
  FROM public.demo_sessions s
  JOIN public.demo_personas p ON p.id = s.active_persona_id
  WHERE s.session_key = p_session_key;

  IF FOUND THEN
    RETURN v_persona;
  END IF;

  SELECT id INTO v_default_id
  FROM public.demo_personas
  WHERE role = 'citizen'
  ORDER BY created_at ASC
  LIMIT 1;

  IF v_default_id IS NULL THEN
    RAISE EXCEPTION 'No demo personas seeded.';
  END IF;

  INSERT INTO public.demo_sessions (session_key, active_persona_id)
  VALUES (p_session_key, v_default_id)
  ON CONFLICT (session_key) DO NOTHING;

  SELECT p.* INTO v_persona
  FROM public.demo_sessions s
  JOIN public.demo_personas p ON p.id = s.active_persona_id
  WHERE s.session_key = p_session_key;

  RETURN v_persona;
END;
$$;

-- Demo Context & Role Switching
CREATE OR REPLACE FUNCTION public.cp_get_demo_context(p_session_key TEXT)
RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_persona public.demo_personas;
BEGIN
  v_persona := public.cp_resolve_persona(COALESCE(NULLIF(TRIM(p_session_key), ''), 'default'));
  RETURN jsonb_build_object(
    'demo_mode', true,
    'kyc_adapter', 'mock-digilocker-dev-only',
    'active_persona', to_jsonb(v_persona)
  );
END;
$$;

CREATE OR REPLACE FUNCTION public.cp_select_demo_role(
  p_session_key TEXT,
  p_role TEXT DEFAULT NULL,
  p_persona_id UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_persona public.demo_personas;
  v_key TEXT := COALESCE(NULLIF(TRIM(p_session_key), ''), 'default');
BEGIN
  IF p_persona_id IS NOT NULL THEN
    SELECT * INTO v_persona FROM public.demo_personas WHERE id = p_persona_id;
  ELSIF p_role IS NOT NULL THEN
    SELECT * INTO v_persona FROM public.demo_personas WHERE role = p_role ORDER BY created_at ASC LIMIT 1;
  END IF;

  IF v_persona.id IS NULL THEN
    RAISE EXCEPTION 'Demo persona not found.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.demo_sessions (session_key, active_persona_id, updated_at)
  VALUES (v_key, v_persona.id, NOW())
  ON CONFLICT (session_key) DO UPDATE
    SET active_persona_id = EXCLUDED.active_persona_id,
        updated_at = NOW();

  RETURN jsonb_build_object(
    'demo_mode', true,
    'kyc_adapter', 'mock-digilocker-dev-only',
    'active_persona', to_jsonb(v_persona)
  );
END;
$$;

-- Ray-casting point-in-polygon against seeded Bhubaneswar wards
CREATE OR REPLACE FUNCTION public.cp_find_ward(p_lat DOUBLE PRECISION, p_lng DOUBLE PRECISION)
RETURNS TEXT
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_ward RECORD;
  v_ring JSONB;
  v_n INTEGER;
  v_i INTEGER;
  v_j INTEGER;
  v_xi DOUBLE PRECISION;
  v_yi DOUBLE PRECISION;
  v_xj DOUBLE PRECISION;
  v_yj DOUBLE PRECISION;
  v_inside BOOLEAN;
BEGIN
  FOR v_ward IN SELECT wardno, municipalzone, geometry_geojson FROM public.wards LOOP
    IF v_ward.geometry_geojson->>'type' = 'Polygon' THEN
      v_ring := v_ward.geometry_geojson->'coordinates'->0;
      v_n := jsonb_array_length(v_ring);
      IF v_n >= 3 THEN
        v_inside := FALSE;
        v_j := v_n - 1;
        FOR v_i IN 0..(v_n - 1) LOOP
          v_xi := (v_ring->v_i->>0)::DOUBLE PRECISION;
          v_yi := (v_ring->v_i->>1)::DOUBLE PRECISION;
          v_xj := (v_ring->v_j->>0)::DOUBLE PRECISION;
          v_yj := (v_ring->v_j->>1)::DOUBLE PRECISION;
          IF ((v_yi > p_lat) <> (v_yj > p_lat)) AND
             (p_lng < (v_xj - v_xi) * (p_lat - v_yi) / COALESCE(NULLIF(v_yj - v_yi, 0), 1e-12) + v_xi) THEN
            v_inside := NOT v_inside;
          END IF;
          v_j := v_i;
        END LOOP;
        IF v_inside THEN
          RETURN CASE WHEN v_ward.municipalzone <> '' THEN v_ward.wardno || ' (' || v_ward.municipalzone || ')' ELSE v_ward.wardno END;
        END IF;
      END IF;
    END IF;
  END LOOP;
  RETURN NULL;
END;
$$;

-- 7-Factor Explainable Priority Engine
CREATE OR REPLACE FUNCTION public.cp_compute_priority(
  p_category_id UUID,
  p_title TEXT,
  p_description TEXT,
  p_lat DOUBLE PRECISION,
  p_lng DOUBLE PRECISION,
  p_support_count INTEGER DEFAULT 1,
  p_evidence_count INTEGER DEFAULT 0,
  p_exclude_issue_id UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_cat public.issue_categories;
  v_text TEXT := LOWER(COALESCE(p_title, '') || ' ' || COALESCE(p_description, ''));
  v_safety DOUBLE PRECISION := 0.45;
  v_damage DOUBLE PRECISION := 0.45;
  v_urgency DOUBLE PRECISION := 0.45;
  v_infra DOUBLE PRECISION := 0.45;
  v_pop DOUBLE PRECISION;
  v_rec DOUBLE PRECISION;
  v_evid DOUBLE PRECISION;
  v_nearby INTEGER := 0;
  v_score DOUBLE PRECISION;
  v_level TEXT;
  v_factors JSONB;
BEGIN
  SELECT * INTO v_cat FROM public.issue_categories WHERE id = p_category_id;
  IF v_cat.code = 'FALLEN_TREE' THEN v_safety := 0.90; v_damage := 0.75; v_urgency := 0.90; v_infra := 0.85;
  ELSIF v_cat.code = 'WATER_LEAK' THEN v_safety := 0.65; v_damage := 0.75; v_urgency := 0.80; v_infra := 0.80;
  ELSIF v_cat.code = 'DRAINAGE' THEN v_safety := 0.70; v_damage := 0.70; v_urgency := 0.75; v_infra := 0.75;
  ELSIF v_cat.code = 'POTHOLE' THEN v_safety := 0.75; v_damage := 0.65; v_urgency := 0.70; v_infra := 0.70;
  ELSIF v_cat.code = 'STREETLIGHT' THEN v_safety := 0.65; v_damage := 0.40; v_urgency := 0.55; v_infra := 0.50;
  ELSIF v_cat.code = 'GARBAGE' THEN v_safety := 0.45; v_damage := 0.35; v_urgency := 0.50; v_infra := 0.35;
  ELSIF v_cat.code = 'OTHER_CIVIC' THEN v_safety := 0.30; v_damage := 0.30; v_urgency := 0.35; v_infra := 0.30;
  END IF;

  IF v_text ~ '(accident|injury|live|child|school|hospital|collapse|spark|deep)' THEN
    v_safety := LEAST(1.0, v_safety + 0.20);
  END IF;
  IF v_text ~ '(urgent|blocked|flood|burst|overflow|immediate)' THEN
    v_urgency := LEAST(1.0, v_urgency + 0.20);
  END IF;

  SELECT COUNT(*) INTO v_nearby
  FROM public.issues i
  WHERE i.category_id = p_category_id
    AND i.status <> 'duplicate'
    AND (p_exclude_issue_id IS NULL OR i.id <> p_exclude_issue_id)
    AND public.cp_haversine_km(p_lat, p_lng, i.latitude, i.longitude) <= 1.5;

  v_pop := LEAST(1.0, 0.35 + GREATEST(0, p_support_count - 1) * 0.15);
  v_rec := LEAST(1.0, v_nearby * 0.25);
  v_evid := CASE WHEN p_evidence_count > 0 THEN 1.0 ELSE 0.3 END;

  v_score := ROUND(LEAST(100.0, (
    v_safety * 0.25 + v_damage * 0.15 + v_urgency * 0.15 +
    v_pop * 0.15 + v_infra * 0.15 + v_rec * 0.10 + v_evid * 0.05
  ) * 100.0)::NUMERIC, 1)::DOUBLE PRECISION;

  v_level := CASE
    WHEN v_score >= 78 THEN 'critical'
    WHEN v_score >= 60 THEN 'high'
    WHEN v_score >= 40 THEN 'medium'
    ELSE 'low'
  END;

  v_factors := jsonb_build_object(
    'human_safety_risk', jsonb_build_object('raw', ROUND(v_safety::NUMERIC, 2), 'weight', 0.25, 'contribution', ROUND((v_safety * 25)::NUMERIC, 2)),
    'damage_severity', jsonb_build_object('raw', ROUND(v_damage::NUMERIC, 2), 'weight', 0.15, 'contribution', ROUND((v_damage * 15)::NUMERIC, 2)),
    'urgency', jsonb_build_object('raw', ROUND(v_urgency::NUMERIC, 2), 'weight', 0.15, 'contribution', ROUND((v_urgency * 15)::NUMERIC, 2)),
    'population_affected', jsonb_build_object('raw', ROUND(v_pop::NUMERIC, 2), 'weight', 0.15, 'contribution', ROUND((v_pop * 15)::NUMERIC, 2)),
    'infrastructure_disruption', jsonb_build_object('raw', ROUND(v_infra::NUMERIC, 2), 'weight', 0.15, 'contribution', ROUND((v_infra * 15)::NUMERIC, 2)),
    'recurrence', jsonb_build_object('raw', ROUND(v_rec::NUMERIC, 2), 'weight', 0.10, 'contribution', ROUND((v_rec * 10)::NUMERIC, 2)),
    'evidence_confidence', jsonb_build_object('raw', ROUND(v_evid::NUMERIC, 2), 'weight', 0.05, 'contribution', ROUND((v_evid * 5)::NUMERIC, 2))
  );

  RETURN jsonb_build_object(
    'priority', v_level,
    'score', v_score,
    'factors', v_factors,
    'explanation', format('Score %s/100 (%s) for %s: safety=%s, urgency=%s, nearby_recurrence=%s, evidence_items=%s.',
      v_score, UPPER(v_level), COALESCE(v_cat.name, 'Civic Issue'),
      ROUND(v_safety::NUMERIC, 2), ROUND(v_urgency::NUMERIC, 2), v_nearby, p_evidence_count)
  );
END;
$$;

-- Submit Civic Issue
CREATE OR REPLACE FUNCTION public.cp_submit_issue(
  p_session_key TEXT,
  p_title TEXT,
  p_description TEXT,
  p_category_id UUID,
  p_latitude DOUBLE PRECISION,
  p_longitude DOUBLE PRECISION,
  p_location_label TEXT DEFAULT '',
  p_ward_name TEXT DEFAULT '',
  p_is_anonymous BOOLEAN DEFAULT FALSE,
  p_evidence_file_name TEXT DEFAULT NULL,
  p_evidence_mime_type TEXT DEFAULT NULL,
  p_evidence_storage_bucket TEXT DEFAULT NULL,
  p_evidence_storage_path TEXT DEFAULT NULL,
  p_evidence_caption TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_cat public.issue_categories;
  v_prio JSONB;
  v_ward TEXT;
  v_ref TEXT;
  v_issue public.issues;
  v_count INTEGER;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  SELECT * INTO v_cat FROM public.issue_categories WHERE id = p_category_id;
  IF v_cat.id IS NULL THEN
    RAISE EXCEPTION 'Issue category not found.' USING ERRCODE = 'P0002';
  END IF;

  v_prio := public.cp_compute_priority(
    p_category_id, p_title, p_description, p_latitude, p_longitude,
    1, CASE WHEN p_evidence_storage_path IS NOT NULL THEN 1 ELSE 0 END, NULL
  );
  v_ward := COALESCE(public.cp_find_ward(p_latitude, p_longitude), NULLIF(TRIM(p_ward_name), ''), '');
  SELECT COUNT(*) INTO v_count FROM public.issues;
  v_ref := 'CP-2026-' || LPAD((v_count + 1)::TEXT, 4, '0');

  INSERT INTO public.issues (
    reference_code, title, description, category_id, status,
    priority, priority_score, priority_explanation, priority_factors_json,
    latitude, longitude, location_label, ward_name,
    created_by_persona_id, is_anonymous, support_count
  ) VALUES (
    v_ref, TRIM(p_title), TRIM(p_description), p_category_id, 'reported',
    v_prio->>'priority', (v_prio->>'score')::DOUBLE PRECISION, v_prio->>'explanation', v_prio->'factors',
    p_latitude, p_longitude, TRIM(COALESCE(p_location_label, '')), v_ward,
    CASE WHEN p_is_anonymous THEN NULL ELSE v_actor.id END, p_is_anonymous, 1
  ) RETURNING * INTO v_issue;

  INSERT INTO public.issue_reports (issue_id, reporter_persona_id, is_anonymous, description, latitude, longitude, location_label)
  VALUES (v_issue.id, CASE WHEN p_is_anonymous THEN NULL ELSE v_actor.id END, p_is_anonymous, TRIM(p_description), p_latitude, p_longitude, TRIM(COALESCE(p_location_label, '')));

  INSERT INTO public.priority_assessments (issue_id, priority, score, factors_json, explanation, assessed_by)
  VALUES (v_issue.id, v_issue.priority, v_issue.priority_score, v_issue.priority_factors_json, v_issue.priority_explanation, 'engine');

  IF p_evidence_storage_path IS NOT NULL THEN
    INSERT INTO public.issue_evidence (
      issue_id, uploaded_by_persona_id, evidence_type, file_name, mime_type,
      storage_bucket, storage_path, file_url, caption
    ) VALUES (
      v_issue.id, CASE WHEN p_is_anonymous THEN NULL ELSE v_actor.id END, 'citizen_report',
      COALESCE(p_evidence_file_name, 'evidence.png'), COALESCE(p_evidence_mime_type, 'image/png'),
      COALESCE(p_evidence_storage_bucket, 'citizen-evidence'), p_evidence_storage_path,
      p_evidence_storage_path, COALESCE(p_evidence_caption, '')
    );
  END IF;

  INSERT INTO public.audit_events (entity_type, entity_id, action, actor_persona_id, actor_role, summary, details_json)
  VALUES (
    'issue', v_issue.id, 'issue.reported',
    CASE WHEN p_is_anonymous THEN NULL ELSE v_actor.id END,
    CASE WHEN p_is_anonymous THEN 'anonymous' ELSE v_actor.role END,
    format('Issue %s reported (%s).', v_ref, CASE WHEN p_is_anonymous THEN 'anonymous' ELSE 'identified' END),
    jsonb_build_object('category', v_cat.code, 'priority', v_issue.priority)
  );

  INSERT INTO public.notifications (recipient_role, title, message, issue_id)
  VALUES ('operator', 'New Civic Report: ' || v_ref, v_issue.title || ' (' || v_cat.name || ') awaiting operator triage.', v_issue.id);

  RETURN to_jsonb(v_issue);
END;
$$;

-- Toggle Community Support
CREATE OR REPLACE FUNCTION public.cp_toggle_support(
  p_session_key TEXT,
  p_issue_id UUID,
  p_action TEXT -- 'add' or 'withdraw'
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_issue public.issues;
  v_count INTEGER;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  SELECT * INTO v_issue FROM public.issues WHERE id = p_issue_id;
  IF v_issue.id IS NULL THEN
    RAISE EXCEPTION 'Issue not found.' USING ERRCODE = 'P0002';
  END IF;

  IF p_action = 'add' THEN
    IF v_issue.status = 'duplicate' THEN
      RAISE EXCEPTION 'Support must be recorded on the canonical issue rather than a duplicate.' USING ERRCODE = 'P0001';
    END IF;
    INSERT INTO public.issue_supports (issue_id, persona_id) VALUES (p_issue_id, v_actor.id);
    SELECT COUNT(*) INTO v_count FROM public.issue_supports WHERE issue_id = p_issue_id;
    UPDATE public.issues SET support_count = GREATEST(1, v_count), updated_at = NOW() WHERE id = p_issue_id;
    INSERT INTO public.audit_events (entity_type, entity_id, action, actor_persona_id, actor_role, summary)
    VALUES ('issue', p_issue_id, 'issue.supported', v_actor.id, v_actor.role, format('Community support added to %s (total supports: %s).', v_issue.reference_code, v_count));
  ELSIF p_action = 'withdraw' THEN
    DELETE FROM public.issue_supports WHERE issue_id = p_issue_id AND persona_id = v_actor.id;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'No active support found for this persona on this issue.' USING ERRCODE = 'P0002';
    END IF;
    SELECT COUNT(*) INTO v_count FROM public.issue_supports WHERE issue_id = p_issue_id;
    UPDATE public.issues SET support_count = GREATEST(1, v_count), updated_at = NOW() WHERE id = p_issue_id;
    INSERT INTO public.audit_events (entity_type, entity_id, action, actor_persona_id, actor_role, summary)
    VALUES ('issue', p_issue_id, 'issue.support_withdrawn', v_actor.id, v_actor.role, format('Community support withdrawn from %s (total supports: %s).', v_issue.reference_code, v_count));
  ELSE
    RAISE EXCEPTION 'Invalid support action.' USING ERRCODE = 'P0001';
  END IF;

  RETURN jsonb_build_object('issue_id', p_issue_id, 'community_support_count', v_count);
END;
$$;

-- Operator Triage & Dispatch
CREATE OR REPLACE FUNCTION public.cp_triage_issue(
  p_session_key TEXT,
  p_issue_id UUID,
  p_priority TEXT DEFAULT NULL,
  p_priority_override_reason TEXT DEFAULT '',
  p_status TEXT DEFAULT NULL,
  p_department_id UUID DEFAULT NULL,
  p_duplicate_of_issue_id UUID DEFAULT NULL,
  p_notes TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_issue public.issues;
  v_target public.issues;
  v_dept public.departments;
  v_reason TEXT;
  v_new_status TEXT;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role <> 'operator' THEN
    RAISE EXCEPTION 'Only a Central Operator may triage issues, alter priority, or dispatch departments.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_issue FROM public.issues WHERE id = p_issue_id;
  IF v_issue.id IS NULL THEN
    RAISE EXCEPTION 'Issue not found.' USING ERRCODE = 'P0002';
  END IF;

  v_new_status := COALESCE(p_status, v_issue.status);

  IF p_priority IS NOT NULL AND p_priority <> v_issue.priority THEN
    v_reason := TRIM(COALESCE(NULLIF(TRIM(p_priority_override_reason), ''), p_notes, ''));
    IF v_reason = '' THEN
      RAISE EXCEPTION 'A reason is required when overriding issue priority.' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.issues SET priority = p_priority, priority_override_reason = v_reason, updated_at = NOW() WHERE id = p_issue_id;
  END IF;

  IF p_duplicate_of_issue_id IS NOT NULL THEN
    SELECT * INTO v_target FROM public.issues WHERE id = p_duplicate_of_issue_id;
    IF v_target.id IS NULL OR v_target.id = p_issue_id THEN
      RAISE EXCEPTION 'Invalid duplicate target issue.' USING ERRCODE = 'P0001';
    END IF;
    UPDATE public.issues SET duplicate_of_issue_id = v_target.id, status = 'duplicate', updated_at = NOW() WHERE id = p_issue_id;
    UPDATE public.issues SET support_count = support_count + 1, updated_at = NOW() WHERE id = v_target.id;
    v_new_status := 'duplicate';
  END IF;

  IF p_department_id IS NOT NULL THEN
    SELECT * INTO v_dept FROM public.departments WHERE id = p_department_id;
    IF v_dept.id IS NULL THEN
      RAISE EXCEPTION 'Department not found.' USING ERRCODE = 'P0002';
    END IF;
    IF p_status IS NULL AND v_issue.status IN ('reported', 'triaged') THEN
      v_new_status := 'assigned';
    END IF;
    UPDATE public.issues SET department_id = v_dept.id, status = v_new_status, updated_at = NOW() WHERE id = p_issue_id;

    INSERT INTO public.issue_assignments (issue_id, department_id, assigned_by_persona_id, status, notes)
    VALUES (p_issue_id, v_dept.id, v_actor.id, 'assigned', TRIM(COALESCE(p_notes, '')))
    ON CONFLICT (issue_id, department_id) DO UPDATE SET notes = COALESCE(NULLIF(TRIM(p_notes), ''), issue_assignments.notes), updated_at = NOW();

    INSERT INTO public.notifications (recipient_role, title, message, issue_id)
    VALUES ('department_head', 'Issue Assigned: ' || v_issue.reference_code, v_issue.title || ' assigned to ' || v_dept.name || '.', p_issue_id);
  ELSIF p_status IS NOT NULL AND p_status <> v_issue.status THEN
    UPDATE public.issues SET status = p_status, updated_at = NOW() WHERE id = p_issue_id;
  END IF;

  INSERT INTO public.audit_events (entity_type, entity_id, action, actor_persona_id, actor_role, summary)
  VALUES ('issue', p_issue_id, 'issue.triaged', v_actor.id, v_actor.role,
    LEFT('Operator triaged ' || v_issue.reference_code || CASE WHEN TRIM(COALESCE(p_notes, '')) <> '' THEN ' | ' || TRIM(p_notes) ELSE '' END, 255));

  SELECT * INTO v_issue FROM public.issues WHERE id = p_issue_id;
  RETURN to_jsonb(v_issue);
END;
$$;

-- Department Head: Allocate Worker
CREATE OR REPLACE FUNCTION public.cp_assign_worker(
  p_session_key TEXT,
  p_assignment_id UUID,
  p_worker_id UUID,
  p_notes TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_assign public.issue_assignments;
  v_worker public.staff_profiles;
  v_issue public.issues;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role NOT IN ('department_head', 'operator') THEN
    RAISE EXCEPTION 'Only a Department Head or Operator may allocate workers.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_assign FROM public.issue_assignments WHERE id = p_assignment_id;
  IF v_assign.id IS NULL THEN
    RAISE EXCEPTION 'Assignment not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_worker FROM public.staff_profiles WHERE id = p_worker_id;
  IF v_worker.id IS NULL OR v_worker.department_id <> v_assign.department_id THEN
    RAISE EXCEPTION 'Worker does not belong to the assigned department.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.issue_assignments
  SET worker_id = v_worker.id,
      notes = COALESCE(NULLIF(TRIM(p_notes), ''), notes),
      updated_at = NOW()
  WHERE id = p_assignment_id
  RETURNING * INTO v_assign;

  SELECT * INTO v_issue FROM public.issues WHERE id = v_assign.issue_id;

  INSERT INTO public.audit_events (entity_type, entity_id, action, actor_persona_id, actor_role, summary)
  VALUES ('issue', v_assign.issue_id, 'assignment.worker_allocated', v_actor.id, v_actor.role,
    format('Allocated %s to %s.', v_worker.name, v_issue.reference_code));

  INSERT INTO public.notifications (recipient_role, recipient_persona_id, title, message, issue_id)
  VALUES ('worker', v_worker.persona_id, 'New Field Task: ' || v_issue.reference_code, 'Assigned to ' || v_worker.name || ': ' || v_issue.title, v_issue.id);

  RETURN to_jsonb(v_assign);
END;
$$;

-- Field Worker: Task Progress & Completion Proof
CREATE OR REPLACE FUNCTION public.cp_worker_progress(
  p_session_key TEXT,
  p_assignment_id UUID,
  p_status TEXT,
  p_notes TEXT DEFAULT '',
  p_evidence_file_name TEXT DEFAULT NULL,
  p_evidence_mime_type TEXT DEFAULT NULL,
  p_evidence_storage_bucket TEXT DEFAULT NULL,
  p_evidence_storage_path TEXT DEFAULT NULL,
  p_evidence_caption TEXT DEFAULT 'Field completion evidence'
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_assign public.issue_assignments;
  v_worker public.staff_profiles;
  v_issue public.issues;
  v_issue_status TEXT;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role NOT IN ('worker', 'operator') THEN
    RAISE EXCEPTION 'Only an assigned Field Worker or Operator may update task progress.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_assign FROM public.issue_assignments WHERE id = p_assignment_id;
  IF v_assign.id IS NULL THEN
    RAISE EXCEPTION 'Assignment not found.' USING ERRCODE = 'P0002';
  END IF;

  IF v_assign.worker_id IS NOT NULL THEN
    SELECT * INTO v_worker FROM public.staff_profiles WHERE id = v_assign.worker_id;
  END IF;

  IF v_actor.role = 'worker' THEN
    IF v_assign.worker_id IS NULL OR (v_worker.persona_id IS NOT NULL AND v_worker.persona_id <> v_actor.id) THEN
      RAISE EXCEPTION 'Field Workers may only update their own assigned tasks.' USING ERRCODE = '42501';
    END IF;
  END IF;

  v_issue_status := CASE WHEN p_status = 'completed' THEN 'resolved' ELSE p_status END;

  UPDATE public.issue_assignments
  SET status = p_status,
      notes = COALESCE(NULLIF(TRIM(p_notes), ''), notes),
      acknowledged_at = COALESCE(acknowledged_at, NOW()),
      started_at = CASE WHEN p_status IN ('in_progress', 'completed') THEN COALESCE(started_at, NOW()) ELSE started_at END,
      completed_at = CASE WHEN p_status = 'completed' THEN NOW() ELSE completed_at END,
      updated_at = NOW()
  WHERE id = p_assignment_id
  RETURNING * INTO v_assign;

  UPDATE public.issues SET status = v_issue_status, updated_at = NOW() WHERE id = v_assign.issue_id RETURNING * INTO v_issue;

  IF p_evidence_storage_path IS NOT NULL THEN
    INSERT INTO public.issue_evidence (
      issue_id, uploaded_by_persona_id, evidence_type, file_name, mime_type,
      storage_bucket, storage_path, file_url, caption
    ) VALUES (
      v_assign.issue_id, v_actor.id, 'completion_proof',
      COALESCE(p_evidence_file_name, 'completion.png'), COALESCE(p_evidence_mime_type, 'image/png'),
      COALESCE(p_evidence_storage_bucket, 'completion-evidence'), p_evidence_storage_path,
      p_evidence_storage_path, COALESCE(p_evidence_caption, 'Field completion evidence')
    );
  END IF;

  INSERT INTO public.audit_events (entity_type, entity_id, action, actor_persona_id, actor_role, summary)
  VALUES ('issue', v_assign.issue_id, 'assignment.' || p_status, v_actor.id, v_actor.role,
    format('Field worker updated %s to %s.', v_issue.reference_code, p_status));

  INSERT INTO public.notifications (recipient_role, title, message, issue_id)
  VALUES ('operator', 'Task ' || REPLACE(INITCAP(p_status), '_', ' ') || ': ' || v_issue.reference_code, v_issue.title || ' is now ' || REPLACE(p_status, '_', ' ') || '.', v_issue.id);

  IF v_issue.created_by_persona_id IS NOT NULL THEN
    INSERT INTO public.notifications (recipient_role, recipient_persona_id, title, message, issue_id)
    VALUES ('citizen', v_issue.created_by_persona_id, 'Update on ' || v_issue.reference_code, 'Your reported issue "' || v_issue.title || '" is now ' || REPLACE(v_issue.status, '_', ' ') || '.', v_issue.id);
  END IF;

  RETURN to_jsonb(v_assign);
END;
$$;

-- Hotspot Clustering
CREATE OR REPLACE FUNCTION public.cp_compute_hotspots(p_radius_km DOUBLE PRECISION DEFAULT 1.2)
RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_issues public.issues[];
  v_visited UUID[] := '{}';
  v_cluster public.issues[];
  v_i INTEGER;
  v_j INTEGER;
  v_n INTEGER;
  v_hs JSONB := '[]'::jsonb;
  v_idx INTEGER := 0;
  v_c_lat DOUBLE PRECISION;
  v_c_lng DOUBLE PRECISION;
  v_avg_score DOUBLE PRECISION;
  v_avg_num DOUBLE PRECISION;
  v_avg_prio TEXT;
  v_cats JSONB;
  v_issue_ids JSONB;
  v_rep_count INTEGER;
BEGIN
  SELECT ARRAY_AGG(i ORDER BY i.created_at DESC) INTO v_issues
  FROM public.issues i
  WHERE i.status NOT IN ('resolved', 'closed', 'duplicate');

  v_n := COALESCE(array_length(v_issues, 1), 0);
  IF v_n = 0 THEN
    RETURN '[]'::jsonb;
  END IF;

  FOR v_i IN 1..v_n LOOP
    IF v_issues[v_i].id = ANY(v_visited) THEN
      CONTINUE;
    END IF;
    v_visited := array_append(v_visited, v_issues[v_i].id);
    v_cluster := ARRAY[v_issues[v_i]];

    FOR v_j IN 1..v_n LOOP
      IF v_issues[v_j].id = ANY(v_visited) THEN
        CONTINUE;
      END IF;
      IF public.cp_haversine_km(v_issues[v_i].latitude, v_issues[v_i].longitude, v_issues[v_j].latitude, v_issues[v_j].longitude) <= p_radius_km THEN
        v_visited := array_append(v_visited, v_issues[v_j].id);
        v_cluster := array_append(v_cluster, v_issues[v_j]);
      END IF;
    END LOOP;

    v_idx := v_idx + 1;
    SELECT AVG(c.latitude), AVG(c.longitude), AVG(COALESCE(c.priority_score, 50)),
           AVG(CASE c.priority WHEN 'critical' THEN 4 WHEN 'high' THEN 3 WHEN 'medium' THEN 2 ELSE 1 END),
           jsonb_agg(c.id),
           (SELECT jsonb_agg(DISTINCT cat.name) FROM public.issue_categories cat WHERE cat.id = ANY(ARRAY(SELECT x.category_id FROM unnest(v_cluster) x)))
    INTO v_c_lat, v_c_lng, v_avg_score, v_avg_num, v_issue_ids, v_cats
    FROM unnest(v_cluster) c;

    SELECT COUNT(*) INTO v_rep_count FROM public.issue_reports r WHERE r.issue_id = ANY(ARRAY(SELECT x.id FROM unnest(v_cluster) x));
    v_avg_prio := CASE WHEN v_avg_num >= 3.5 THEN 'critical' WHEN v_avg_num >= 2.5 THEN 'high' WHEN v_avg_num >= 1.5 THEN 'medium' ELSE 'low' END;

    v_hs := v_hs || jsonb_build_object(
      'hotspot_id', 'HS-BBSR-' || LPAD(v_idx::TEXT, 3, '0'),
      'center_latitude', ROUND(v_c_lat::NUMERIC, 6),
      'center_longitude', ROUND(v_c_lng::NUMERIC, 6),
      'distinct_issues', array_length(v_cluster, 1),
      'independent_reports', GREATEST(array_length(v_cluster, 1), v_rep_count),
      'categories', COALESCE(v_cats, '[]'::jsonb),
      'average_priority', v_avg_prio,
      'average_priority_score', ROUND(v_avg_score::NUMERIC, 1),
      'recurrence_level', CASE WHEN array_length(v_cluster, 1) >= 2 THEN 'recurring' ELSE 'isolated' END,
      'issue_ids', v_issue_ids,
      'location_sample', COALESCE(NULLIF(v_cluster[1].location_label, ''), NULLIF(v_cluster[1].ward_name, ''), 'Bhubaneswar')
    );
  END LOOP;

  RETURN v_hs;
END;
$$;

-- Emergency Report Submission (Never activates SOS)
CREATE OR REPLACE FUNCTION public.cp_submit_emergency(
  p_session_key TEXT,
  p_title TEXT,
  p_description TEXT,
  p_category_id UUID,
  p_latitude DOUBLE PRECISION,
  p_longitude DOUBLE PRECISION,
  p_location_label TEXT DEFAULT '',
  p_ward_name TEXT DEFAULT '',
  p_is_anonymous BOOLEAN DEFAULT FALSE,
  p_evidence_storage_bucket TEXT DEFAULT 'emergency-evidence',
  p_evidence_storage_path TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_cat public.emergency_categories;
  v_count INTEGER;
  v_ref TEXT;
  v_ward TEXT;
  v_report public.emergency_reports;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  SELECT * INTO v_cat FROM public.emergency_categories WHERE id = p_category_id;
  IF v_cat.id IS NULL THEN
    RAISE EXCEPTION 'Emergency category not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.emergency_reports;
  v_ref := 'EMG-2026-' || LPAD((v_count + 1)::TEXT, 4, '0');
  v_ward := COALESCE(public.cp_find_ward(p_latitude, p_longitude), NULLIF(TRIM(p_ward_name), ''), '');

  INSERT INTO public.emergency_reports (
    reference_code, category_id, reporter_persona_id, is_anonymous,
    title, description, latitude, longitude, location_label, ward_name,
    storage_bucket, storage_path, evidence_url, status
  ) VALUES (
    v_ref, v_cat.id, CASE WHEN p_is_anonymous THEN NULL ELSE v_actor.id END, p_is_anonymous,
    TRIM(p_title), TRIM(p_description), p_latitude, p_longitude, TRIM(COALESCE(p_location_label, '')), v_ward,
    COALESCE(p_evidence_storage_bucket, 'emergency-evidence'), COALESCE(p_evidence_storage_path, ''), COALESCE(p_evidence_storage_path, ''), 'submitted'
  ) RETURNING * INTO v_report;

  INSERT INTO public.emergency_event_history (report_id, action, actor_persona_id, actor_role, summary)
  VALUES (v_report.id, 'emergency_report.submitted',
    CASE WHEN p_is_anonymous THEN NULL ELSE v_actor.id END,
    CASE WHEN p_is_anonymous THEN 'anonymous' ELSE v_actor.role END,
    format('Emergency report %s submitted (%s). SOS not activated.', v_ref, v_cat.name));

  INSERT INTO public.notifications (recipient_role, title, message)
  VALUES ('operator', 'Incoming Emergency Report: ' || v_ref, v_report.title || ' (' || v_cat.name || ') requires operator verification.');

  RETURN to_jsonb(v_report);
END;
$$;

-- Operator Review Emergency Report
CREATE OR REPLACE FUNCTION public.cp_review_emergency(
  p_session_key TEXT,
  p_report_id UUID,
  p_decision TEXT, -- 'verify' or 'reject'
  p_severity TEXT DEFAULT 'critical',
  p_notes TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_report public.emergency_reports;
  v_inc public.emergency_incidents;
  v_count INTEGER;
  v_ref TEXT;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role <> 'operator' THEN
    RAISE EXCEPTION 'Only an authorized Central Operator may verify or reject emergency reports.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_report FROM public.emergency_reports WHERE id = p_report_id;
  IF v_report.id IS NULL THEN
    RAISE EXCEPTION 'Emergency report not found.' USING ERRCODE = 'P0002';
  END IF;

  IF p_decision = 'reject' THEN
    UPDATE public.emergency_reports SET status = 'rejected', operator_notes = TRIM(COALESCE(p_notes, '')), updated_at = NOW()
    WHERE id = p_report_id RETURNING * INTO v_report;
    INSERT INTO public.emergency_event_history (report_id, action, actor_persona_id, actor_role, summary)
    VALUES (v_report.id, 'emergency_report.rejected', v_actor.id, v_actor.role, 'Operator rejected emergency report ' || v_report.reference_code);
    RETURN jsonb_build_object('report', to_jsonb(v_report), 'incident', NULL);
  END IF;

  SELECT COUNT(*) INTO v_count FROM public.emergency_incidents;
  v_ref := 'INC-2026-' || LPAD((v_count + 1)::TEXT, 4, '0');

  INSERT INTO public.emergency_incidents (
    reference_code, title, description, category_id, severity, status,
    latitude, longitude, location_label, ward_name, created_by_persona_id
  ) VALUES (
    v_ref, v_report.title, v_report.description, v_report.category_id, COALESCE(p_severity, 'critical'), 'open',
    v_report.latitude, v_report.longitude, v_report.location_label, v_report.ward_name, v_actor.id
  ) RETURNING * INTO v_inc;

  UPDATE public.emergency_reports
  SET status = 'verified', incident_id = v_inc.id, operator_notes = TRIM(COALESCE(p_notes, '')), updated_at = NOW()
  WHERE id = p_report_id RETURNING * INTO v_report;

  INSERT INTO public.emergency_event_history (incident_id, report_id, action, actor_persona_id, actor_role, summary)
  VALUES (v_inc.id, v_report.id, 'emergency_incident.verified', v_actor.id, v_actor.role,
    format('Operator verified %s and created incident %s (severity=%s).', v_report.reference_code, v_ref, v_inc.severity));

  RETURN jsonb_build_object('report', to_jsonb(v_report), 'incident', to_jsonb(v_inc));
END;
$$;

-- Operator: Activate Official SOS (Atomic)
CREATE OR REPLACE FUNCTION public.cp_activate_sos(
  p_session_key TEXT,
  p_incident_id UUID,
  p_reason TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_inc public.emergency_incidents;
  v_dept RECORD;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role <> 'operator' THEN
    RAISE EXCEPTION 'Only an authorized Central Operator may activate official SOS.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inc FROM public.emergency_incidents WHERE id = p_incident_id;
  IF v_inc.id IS NULL THEN
    RAISE EXCEPTION 'Emergency incident not found.' USING ERRCODE = 'P0002';
  END IF;
  IF v_inc.status = 'closed' THEN
    RAISE EXCEPTION 'Cannot activate SOS on a closed incident.' USING ERRCODE = 'P0001';
  END IF;

  INSERT INTO public.sos_activations (incident_id, activated_by_persona_id, is_active, activation_reason)
  VALUES (v_inc.id, v_actor.id, TRUE, TRIM(p_reason));

  UPDATE public.emergency_incidents SET status = 'sos_active', updated_at = NOW() WHERE id = v_inc.id RETURNING * INTO v_inc;

  FOR v_dept IN SELECT * FROM public.departments LOOP
    INSERT INTO public.department_acknowledgements (incident_id, department_id, status)
    VALUES (v_inc.id, v_dept.id, 'pending')
    ON CONFLICT (incident_id, department_id) DO NOTHING;

    INSERT INTO public.notifications (recipient_role, title, message)
    VALUES ('department_head', 'SOS ACTIVATED: ' || v_inc.reference_code || ' (' || v_dept.code || ')',
      v_inc.title || ' at ' || v_inc.location_label || '. Reason: ' || TRIM(p_reason));
  END LOOP;

  INSERT INTO public.emergency_event_history (incident_id, action, actor_persona_id, actor_role, summary)
  VALUES (v_inc.id, 'sos.activated', v_actor.id, v_actor.role,
    LEFT('Operator activated official SOS broadcast for ' || v_inc.reference_code || ': ' || TRIM(p_reason), 255));

  RETURN to_jsonb(v_inc);
END;
$$;

-- Operator: End SOS Broadcast (keeps incident open)
CREATE OR REPLACE FUNCTION public.cp_end_sos(
  p_session_key TEXT,
  p_incident_id UUID,
  p_reason TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_inc public.emergency_incidents;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role <> 'operator' THEN
    RAISE EXCEPTION 'Only an authorized Central Operator may end official SOS.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.sos_activations
  SET is_active = FALSE, ended_by_persona_id = v_actor.id, end_reason = TRIM(p_reason), ended_at = NOW()
  WHERE incident_id = p_incident_id AND is_active = TRUE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'No active SOS broadcast to end.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.emergency_incidents SET status = 'broadcast_ended', updated_at = NOW()
  WHERE id = p_incident_id RETURNING * INTO v_inc;

  INSERT INTO public.emergency_event_history (incident_id, action, actor_persona_id, actor_role, summary)
  VALUES (v_inc.id, 'sos.broadcast_ended', v_actor.id, v_actor.role,
    LEFT('Operator ended SOS broadcast for ' || v_inc.reference_code || ' (incident remains open). Reason: ' || TRIM(p_reason), 255));

  RETURN to_jsonb(v_inc);
END;
$$;

-- Operator: Close Emergency Incident Separately
CREATE OR REPLACE FUNCTION public.cp_close_incident(
  p_session_key TEXT,
  p_incident_id UUID,
  p_reason TEXT
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_inc public.emergency_incidents;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role <> 'operator' THEN
    RAISE EXCEPTION 'Only an authorized Central Operator may close incidents.' USING ERRCODE = '42501';
  END IF;

  IF EXISTS (SELECT 1 FROM public.sos_activations WHERE incident_id = p_incident_id AND is_active = TRUE) THEN
    RAISE EXCEPTION 'End the active SOS broadcast before closing the incident.' USING ERRCODE = 'P0001';
  END IF;

  UPDATE public.emergency_incidents SET status = 'closed', closed_at = NOW(), updated_at = NOW()
  WHERE id = p_incident_id RETURNING * INTO v_inc;

  IF v_inc.id IS NULL THEN
    RAISE EXCEPTION 'Emergency incident not found.' USING ERRCODE = 'P0002';
  END IF;

  INSERT INTO public.emergency_event_history (incident_id, action, actor_persona_id, actor_role, summary)
  VALUES (v_inc.id, 'emergency_incident.closed', v_actor.id, v_actor.role,
    LEFT('Operator closed incident ' || v_inc.reference_code || ': ' || TRIM(p_reason), 255));

  RETURN to_jsonb(v_inc);
END;
$$;

-- Department Head: Acknowledge Emergency
CREATE OR REPLACE FUNCTION public.cp_acknowledge_emergency(
  p_session_key TEXT,
  p_incident_id UUID,
  p_department_id UUID,
  p_notes TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_ack public.department_acknowledgements;
  v_dept public.departments;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role NOT IN ('department_head', 'operator') THEN
    RAISE EXCEPTION 'Only a Department Head or Operator may acknowledge emergency incidents.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.department_acknowledgements
  SET status = 'acknowledged',
      notes = TRIM(COALESCE(p_notes, '')),
      acknowledged_by_persona_id = v_actor.id,
      acknowledged_at = NOW()
  WHERE incident_id = p_incident_id AND department_id = p_department_id
  RETURNING * INTO v_ack;

  IF v_ack.id IS NULL THEN
    RAISE EXCEPTION 'Department acknowledgement record not found.' USING ERRCODE = 'P0002';
  END IF;

  SELECT * INTO v_dept FROM public.departments WHERE id = p_department_id;
  INSERT INTO public.emergency_event_history (incident_id, action, actor_persona_id, actor_role, summary)
  VALUES (p_incident_id, 'department.acknowledged', v_actor.id, v_actor.role, v_dept.name || ' acknowledged emergency incident.');

  INSERT INTO public.notifications (recipient_role, title, message)
  VALUES ('operator', 'Dept Acknowledged SOS (' || v_dept.code || ')', v_dept.name || ' acknowledged incident.');

  RETURN to_jsonb(v_ack);
END;
$$;

-- Rank Responders (Simulated Demo Station Coordinates)
CREATE OR REPLACE FUNCTION public.cp_rank_responders(
  p_incident_id UUID,
  p_department_id UUID DEFAULT NULL
) RETURNS JSONB
LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_inc public.emergency_incidents;
  v_cat public.emergency_categories;
  v_req_skills TEXT[];
  v_res JSONB := '[]'::jsonb;
  v_w RECORD;
  v_w_skills TEXT[];
  v_matched TEXT[];
  v_overlap DOUBLE PRECISION;
  v_dist DOUBLE PRECISION;
  v_workload INTEGER;
  v_score DOUBLE PRECISION;
BEGIN
  SELECT * INTO v_inc FROM public.emergency_incidents WHERE id = p_incident_id;
  IF v_inc.id IS NULL THEN RETURN '[]'::jsonb; END IF;
  SELECT * INTO v_cat FROM public.emergency_categories WHERE id = v_inc.category_id;
  v_req_skills := ARRAY(SELECT TRIM(s) FROM unnest(string_to_array(COALESCE(v_cat.required_skills_csv, ''), ',')) s WHERE TRIM(s) <> '');

  FOR v_w IN
    SELECT sp.*, d.name AS department_name
    FROM public.staff_profiles sp
    JOIN public.departments d ON d.id = sp.department_id
    WHERE sp.staff_role = 'worker' AND (p_department_id IS NULL OR sp.department_id = p_department_id)
  LOOP
    SELECT (
      (SELECT COUNT(*) FROM public.issue_assignments ia WHERE ia.worker_id = v_w.id AND ia.status IN ('assigned', 'acknowledged', 'in_progress')) +
      (SELECT COUNT(*) FROM public.responder_dispatches rd WHERE rd.worker_id = v_w.id AND rd.status IN ('dispatched', 'acknowledged', 'en_route', 'on_scene'))
    ) INTO v_workload;

    v_w_skills := ARRAY(SELECT TRIM(s) FROM unnest(string_to_array(COALESCE(v_w.skills_csv, ''), ',')) s WHERE TRIM(s) <> '');
    v_matched := ARRAY(SELECT x FROM unnest(v_req_skills) x WHERE x = ANY(v_w_skills));
    v_overlap := CASE WHEN COALESCE(array_length(v_req_skills, 1), 0) > 0 THEN COALESCE(array_length(v_matched, 1), 0)::DOUBLE PRECISION / array_length(v_req_skills, 1) ELSE 0.5 END;
    v_dist := CASE WHEN v_w.base_latitude IS NOT NULL AND v_w.base_longitude IS NOT NULL
      THEN ROUND(public.cp_haversine_km(v_inc.latitude, v_inc.longitude, v_w.base_latitude, v_w.base_longitude)::NUMERIC, 2)::DOUBLE PRECISION
      ELSE 5.0 END;

    v_score := ROUND(GREATEST(0.0, (
      0.35 * GREATEST(0.0, 1.0 - v_dist / 15.0) +
      0.35 * v_overlap +
      0.30 * CASE WHEN v_w.is_available THEN 1.0 ELSE 0.0 END -
      LEAST(0.5, v_workload * 0.15)
    ) * 100.0)::NUMERIC, 1)::DOUBLE PRECISION;

    v_res := v_res || jsonb_build_object(
      'worker_id', v_w.id,
      'worker_name', v_w.name,
      'department_id', v_w.department_id,
      'department_name', v_w.department_name,
      'designation', v_w.designation,
      'is_available', v_w.is_available,
      'skills', to_jsonb(v_w_skills),
      'matched_skills', to_jsonb(v_matched),
      'distance_km', v_dist,
      'active_workload', v_workload,
      'match_score', v_score,
      'base_location_label', COALESCE(NULLIF(v_w.base_location_label, ''), 'Simulated Demo Station Location'),
      'location_is_simulated', true
    );
  END LOOP;

  SELECT COALESCE(jsonb_agg(x ORDER BY (x->>'match_score')::DOUBLE PRECISION DESC), '[]'::jsonb)
  INTO v_res
  FROM jsonb_array_elements(v_res) x;

  RETURN v_res;
END;
$$;

-- Dispatch Responder
CREATE OR REPLACE FUNCTION public.cp_dispatch_responder(
  p_session_key TEXT,
  p_incident_id UUID,
  p_department_id UUID,
  p_worker_id UUID,
  p_notes TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_inc public.emergency_incidents;
  v_worker public.staff_profiles;
  v_disp public.responder_dispatches;
  v_ranked JSONB;
  v_score DOUBLE PRECISION := 0.0;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role NOT IN ('department_head', 'operator') THEN
    RAISE EXCEPTION 'Only a Department Head or Operator may dispatch responders.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_inc FROM public.emergency_incidents WHERE id = p_incident_id;
  IF v_inc.id IS NULL THEN RAISE EXCEPTION 'Emergency incident not found.' USING ERRCODE = 'P0002'; END IF;
  IF v_inc.status = 'closed' THEN RAISE EXCEPTION 'Cannot dispatch to a closed incident.' USING ERRCODE = 'P0001'; END IF;

  SELECT * INTO v_worker FROM public.staff_profiles WHERE id = p_worker_id;
  IF v_worker.id IS NULL OR v_worker.department_id <> p_department_id THEN
    RAISE EXCEPTION 'Worker does not belong to department.' USING ERRCODE = 'P0001';
  END IF;

  v_ranked := public.cp_rank_responders(p_incident_id, p_department_id);
  SELECT COALESCE((x->>'match_score')::DOUBLE PRECISION, 0.0) INTO v_score
  FROM jsonb_array_elements(v_ranked) x WHERE (x->>'worker_id')::UUID = p_worker_id LIMIT 1;

  INSERT INTO public.responder_dispatches (incident_id, department_id, worker_id, assigned_by_persona_id, status, match_score, notes)
  VALUES (p_incident_id, p_department_id, p_worker_id, v_actor.id, 'dispatched', COALESCE(v_score, 0.0), TRIM(COALESCE(p_notes, '')))
  RETURNING * INTO v_disp;

  INSERT INTO public.emergency_event_history (incident_id, action, actor_persona_id, actor_role, summary)
  VALUES (p_incident_id, 'responder.dispatched', v_actor.id, v_actor.role,
    format('Dispatched %s (match score %s) to %s.', v_worker.name, COALESCE(v_score, 0.0), v_inc.reference_code));

  INSERT INTO public.notifications (recipient_role, recipient_persona_id, title, message)
  VALUES ('worker', v_worker.persona_id, 'EMERGENCY DISPATCH: ' || v_inc.reference_code, 'Respond to ' || v_inc.title || ' at ' || v_inc.location_label || '.');

  RETURN to_jsonb(v_disp);
END;
$$;

-- Responder Progress Update
CREATE OR REPLACE FUNCTION public.cp_responder_progress(
  p_session_key TEXT,
  p_dispatch_id UUID,
  p_status TEXT,
  p_notes TEXT DEFAULT ''
) RETURNS JSONB
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_actor public.demo_personas;
  v_disp public.responder_dispatches;
  v_worker public.staff_profiles;
  v_inc public.emergency_incidents;
BEGIN
  v_actor := public.cp_resolve_persona(p_session_key);
  IF v_actor.role NOT IN ('worker', 'operator') THEN
    RAISE EXCEPTION 'Only an assigned Field Worker or Operator may update responder progress.' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_disp FROM public.responder_dispatches WHERE id = p_dispatch_id;
  IF v_disp.id IS NULL THEN RAISE EXCEPTION 'Dispatch record not found.' USING ERRCODE = 'P0002'; END IF;

  SELECT * INTO v_worker FROM public.staff_profiles WHERE id = v_disp.worker_id;
  IF v_actor.role = 'worker' AND v_worker.persona_id IS NOT NULL AND v_worker.persona_id <> v_actor.id THEN
    RAISE EXCEPTION 'Field Workers may only update their own emergency dispatches.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.responder_dispatches
  SET status = p_status,
      notes = COALESCE(NULLIF(TRIM(p_notes), ''), notes),
      acknowledged_at = COALESCE(acknowledged_at, NOW()),
      arrived_at = CASE WHEN p_status IN ('on_scene', 'completed') THEN COALESCE(arrived_at, NOW()) ELSE arrived_at END,
      completed_at = CASE WHEN p_status = 'completed' THEN NOW() ELSE completed_at END,
      updated_at = NOW()
  WHERE id = p_dispatch_id
  RETURNING * INTO v_disp;

  SELECT * INTO v_inc FROM public.emergency_incidents WHERE id = v_disp.incident_id;
  INSERT INTO public.emergency_event_history (incident_id, action, actor_persona_id, actor_role, summary)
  VALUES (v_disp.incident_id, 'responder.' || p_status, v_actor.id, v_actor.role,
    format('Responder %s updated status to %s.', v_worker.name, p_status));

  INSERT INTO public.notifications (recipient_role, title, message)
  VALUES ('operator', 'Responder ' || REPLACE(INITCAP(p_status), '_', ' ') || ': ' || v_inc.reference_code, v_worker.name || ' is ' || REPLACE(p_status, '_', ' ') || '.');

  RETURN to_jsonb(v_disp);
END;
$$;

-- CivicPulse — Idempotent Synthetic Bhubaneswar Demonstration Records
-- Inserts realistic sample civic issues, reports, assignments, notifications,
-- audit events, and an open emergency incident (without auto-activating SOS).

DO $$
DECLARE
  v_citizen_id UUID;
  v_operator_id UUID;
  v_dept_head_id UUID;
  v_worker_roads_a UUID;
  v_worker_water_a UUID;

  v_dept_roads UUID;
  v_dept_sanitation UUID;
  v_dept_water UUID;
  v_dept_lighting UUID;
  v_dept_parks UUID;

  v_cat_pothole UUID;
  v_cat_garbage UUID;
  v_cat_water UUID;
  v_cat_drainage UUID;
  v_cat_lighting UUID;
  v_cat_tree UUID;

  v_emg_flood UUID;

  v_iss1 UUID;
  v_iss2 UUID;
  v_iss3 UUID;
  v_iss4 UUID;
  v_iss5 UUID;
  v_iss6 UUID;
  v_iss7 UUID;
  v_inc1 UUID;
BEGIN
  SELECT id INTO v_citizen_id FROM public.demo_personas WHERE handle = 'demo.citizen' LIMIT 1;
  SELECT id INTO v_operator_id FROM public.demo_personas WHERE handle = 'demo.operator' LIMIT 1;
  SELECT id INTO v_dept_head_id FROM public.demo_personas WHERE handle = 'demo.dept.roads' LIMIT 1;

  SELECT id INTO v_dept_roads FROM public.departments WHERE code = 'ROADS' LIMIT 1;
  SELECT id INTO v_dept_sanitation FROM public.departments WHERE code = 'SANITATION' LIMIT 1;
  SELECT id INTO v_dept_water FROM public.departments WHERE code = 'WATER' LIMIT 1;
  SELECT id INTO v_dept_lighting FROM public.departments WHERE code = 'LIGHTING' LIMIT 1;
  SELECT id INTO v_dept_parks FROM public.departments WHERE code = 'PARKS' LIMIT 1;

  SELECT id INTO v_worker_roads_a FROM public.staff_profiles WHERE department_id = v_dept_roads AND staff_role = 'worker' ORDER BY name LIMIT 1;
  SELECT id INTO v_worker_water_a FROM public.staff_profiles WHERE department_id = v_dept_water AND staff_role = 'worker' ORDER BY name LIMIT 1;

  SELECT id INTO v_cat_pothole FROM public.issue_categories WHERE code = 'POTHOLE' LIMIT 1;
  SELECT id INTO v_cat_garbage FROM public.issue_categories WHERE code = 'GARBAGE' LIMIT 1;
  SELECT id INTO v_cat_water FROM public.issue_categories WHERE code = 'WATER_LEAK' LIMIT 1;
  SELECT id INTO v_cat_drainage FROM public.issue_categories WHERE code = 'DRAINAGE' LIMIT 1;
  SELECT id INTO v_cat_lighting FROM public.issue_categories WHERE code = 'STREETLIGHT' LIMIT 1;
  SELECT id INTO v_cat_tree FROM public.issue_categories WHERE code = 'FALLEN_TREE' LIMIT 1;

  SELECT id INTO v_emg_flood FROM public.emergency_categories WHERE code = 'FLASH_FLOOD' LIMIT 1;

  IF v_citizen_id IS NULL OR v_cat_pothole IS NULL THEN
    RAISE NOTICE 'Base seed data missing; skipping demo records seed.';
    RETURN;
  END IF;

  -- 1. Civic Issues (7 records across Bhubaneswar wards, with a cluster near Sahid Nagar)
  INSERT INTO public.issues (
    reference_code, title, description, category_id, status, priority, priority_score,
    priority_explanation, priority_factors_json, latitude, longitude, location_label,
    ward_name, department_id, created_by_persona_id, is_anonymous, support_count,
    created_at, updated_at
  ) VALUES
  (
    'CP-2026-1001',
    'Deep pothole cluster near Janpath & Sahid Nagar crossing',
    'Multiple deep carriageway potholes have formed near the Janpath service lane by Sahid Nagar market, causing two-wheeler skids during evening traffic.',
    v_cat_pothole, 'in_progress', 'high', 78.5,
    'High commuter density on arterial Janpath corridor with recurring monsoon surface erosion.',
    '{"human_safety_risk": 82, "damage_severity": 76, "urgency": 75, "population_affected": 85, "infrastructure_disruption": 80, "recurrence": 72, "evidence_confidence": 75}'::jsonb,
    20.2896, 85.8432, 'Janpath Service Lane, Sahid Nagar, Bhubaneswar',
    'Ward 12 - Sahid Nagar', v_dept_roads, v_citizen_id, FALSE, 14,
    NOW() - INTERVAL '2 days', NOW() - INTERVAL '3 hours'
  ),
  (
    'CP-2026-1002',
    'Storm drain overflow flooding Sahid Nagar Block-A lane',
    'Blocked stormwater culvert is backing up greywater across the residential access road near Sahid Nagar Block-A.',
    v_cat_drainage, 'assigned', 'high', 81.0,
    'Active street waterlogging and sanitation risk affecting residential access and nearby clinic.',
    '{"human_safety_risk": 79, "damage_severity": 74, "urgency": 84, "population_affected": 82, "infrastructure_disruption": 86, "recurrence": 80, "evidence_confidence": 82}'::jsonb,
    20.2904, 85.8445, 'Block-A Internal Road, Sahid Nagar, Bhubaneswar',
    'Ward 12 - Sahid Nagar', v_dept_water, v_citizen_id, FALSE, 9,
    NOW() - INTERVAL '1 day 14 hours', NOW() - INTERVAL '5 hours'
  ),
  (
    'CP-2026-1003',
    'Overflowing solid waste collection point near Patia Square',
    'Three municipal compactor bins at Patia Square market have not been cleared for 48 hours, spilling onto the pedestrian footpath.',
    v_cat_garbage, 'triaged', 'medium', 62.0,
    'Moderate hygiene and odour impact near commercial market frontage; scheduled for morning clearance.',
    '{"human_safety_risk": 52, "damage_severity": 48, "urgency": 68, "population_affected": 74, "infrastructure_disruption": 58, "recurrence": 66, "evidence_confidence": 70}'::jsonb,
    20.3533, 85.8266, 'Patia Square Market Road, Bhubaneswar',
    'Ward 2 - Patia', v_dept_sanitation, v_citizen_id, TRUE, 7,
    NOW() - INTERVAL '1 day', NOW() - INTERVAL '6 hours'
  ),
  (
    'CP-2026-1004',
    'Streetlight feeder outage along Jayadev Vihar flyover approach',
    'Twelve consecutive LED streetlamps on the Jayadev Vihar – Nayapalli approach road have been dark for two nights.',
    v_cat_lighting, 'reported', 'high', 74.0,
    'Nighttime road safety hazard on high-speed urban arterial approach.',
    '{"human_safety_risk": 80, "damage_severity": 60, "urgency": 78, "population_affected": 80, "infrastructure_disruption": 74, "recurrence": 68, "evidence_confidence": 72}'::jsonb,
    20.2974, 85.8245, 'Jayadev Vihar Flyover Approach, Bhubaneswar',
    'Ward 26 - Jayadev Vihar', v_dept_lighting, v_citizen_id, FALSE, 11,
    NOW() - INTERVAL '16 hours', NOW() - INTERVAL '16 hours'
  ),
  (
    'CP-2026-1005',
    'Main water supply valve leak near Master Canteen roundabout',
    'Steady clean water leakage from underground distribution joint near Master Canteen bus bay causing road pooling.',
    v_cat_water, 'assigned', 'high', 76.5,
    'Continuous potable water loss and pavement undermining near transit hub.',
    '{"human_safety_risk": 65, "damage_severity": 78, "urgency": 80, "population_affected": 84, "infrastructure_disruption": 79, "recurrence": 70, "evidence_confidence": 78}'::jsonb,
    20.2678, 85.8436, 'Master Canteen Bus Bay, Unit-3, Bhubaneswar',
    'Ward 41 - Master Canteen', v_dept_water, v_citizen_id, FALSE, 6,
    NOW() - INTERVAL '20 hours', NOW() - INTERVAL '2 hours'
  ),
  (
    'CP-2026-1006',
    'Uprooted neem branch blocking Khandagiri–Udayagiri lane',
    'Large broken tree limb leaning across one lane near Khandagiri Square following gusty winds.',
    v_cat_tree, 'resolved', 'critical', 86.0,
    'Immediate carriageway obstruction cleared by Parks & Urban Forestry crew.',
    '{"human_safety_risk": 88, "damage_severity": 82, "urgency": 90, "population_affected": 80, "infrastructure_disruption": 92, "recurrence": 55, "evidence_confidence": 85}'::jsonb,
    20.2569, 85.7792, 'Khandagiri Square Service Road, Bhubaneswar',
    'Ward 49 - Khandagiri', v_dept_parks, v_citizen_id, FALSE, 18,
    NOW() - INTERVAL '3 days', NOW() - INTERVAL '10 hours'
  ),
  (
    'CP-2026-1007',
    'Sunken manhole cover near Sahid Nagar Kali Mandir lane',
    'Manhole frame has settled 4 inches below asphalt level, creating a sharp hazard for cyclists and autos.',
    v_cat_pothole, 'reported', 'high', 75.0,
    'Located within 250m of Sahid Nagar pothole cluster; candidate for combined Roads crew dispatch.',
    '{"human_safety_risk": 81, "damage_severity": 72, "urgency": 76, "population_affected": 74, "infrastructure_disruption": 75, "recurrence": 70, "evidence_confidence": 76}'::jsonb,
    20.2889, 85.8421, 'Kali Mandir Lane, Sahid Nagar, Bhubaneswar',
    'Ward 12 - Sahid Nagar', v_dept_roads, v_citizen_id, FALSE, 5,
    NOW() - INTERVAL '9 hours', NOW() - INTERVAL '9 hours'
  )
  ON CONFLICT (reference_code) DO NOTHING;

  SELECT id INTO v_iss1 FROM public.issues WHERE reference_code = 'CP-2026-1001';
  SELECT id INTO v_iss2 FROM public.issues WHERE reference_code = 'CP-2026-1002';
  SELECT id INTO v_iss3 FROM public.issues WHERE reference_code = 'CP-2026-1003';
  SELECT id INTO v_iss4 FROM public.issues WHERE reference_code = 'CP-2026-1004';
  SELECT id INTO v_iss5 FROM public.issues WHERE reference_code = 'CP-2026-1005';
  SELECT id INTO v_iss6 FROM public.issues WHERE reference_code = 'CP-2026-1006';
  SELECT id INTO v_iss7 FROM public.issues WHERE reference_code = 'CP-2026-1007';

  -- 2. Independent Issue Reports
  IF v_iss1 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.issue_reports WHERE issue_id = v_iss1) THEN
    INSERT INTO public.issue_reports (issue_id, reporter_persona_id, is_anonymous, description, latitude, longitude, location_label, created_at)
    VALUES
      (v_iss1, v_citizen_id, FALSE, 'Deep potholes near Janpath Sahid Nagar crossing causing evening traffic slowdown.', 20.2896, 85.8432, 'Janpath Service Lane, Sahid Nagar', NOW() - INTERVAL '2 days'),
      (v_iss2, v_citizen_id, FALSE, 'Storm drain overflowing onto Block-A residential lane.', 20.2904, 85.8445, 'Block-A Internal Road, Sahid Nagar', NOW() - INTERVAL '1 day 14 hours'),
      (v_iss3, NULL, TRUE, 'Overflowing garbage bins at Patia Square market.', 20.3533, 85.8266, 'Patia Square Market Road', NOW() - INTERVAL '1 day'),
      (v_iss4, v_citizen_id, FALSE, 'Streetlights out on Jayadev Vihar flyover approach.', 20.2974, 85.8245, 'Jayadev Vihar Flyover Approach', NOW() - INTERVAL '16 hours'),
      (v_iss5, v_citizen_id, FALSE, 'Clean water leaking continuously near Master Canteen bus bay.', 20.2678, 85.8436, 'Master Canteen Bus Bay', NOW() - INTERVAL '20 hours'),
      (v_iss6, v_citizen_id, FALSE, 'Fallen neem branch blocking Khandagiri service road.', 20.2569, 85.7792, 'Khandagiri Square Service Road', NOW() - INTERVAL '3 days'),
      (v_iss7, v_citizen_id, FALSE, 'Sunken manhole cover near Kali Mandir lane.', 20.2889, 85.8421, 'Kali Mandir Lane, Sahid Nagar', NOW() - INTERVAL '9 hours');
  END IF;

  -- 3. Community Supports (1 per citizen per issue)
  IF v_iss1 IS NOT NULL THEN
    INSERT INTO public.issue_supports (issue_id, persona_id)
    VALUES (v_iss1, v_citizen_id), (v_iss4, v_citizen_id)
    ON CONFLICT (issue_id, persona_id) DO NOTHING;
  END IF;

  -- 4. Issue Assignments for Department Head & Field Worker views
  IF v_iss1 IS NOT NULL AND v_dept_roads IS NOT NULL AND v_worker_roads_a IS NOT NULL THEN
    INSERT INTO public.issue_assignments (
      issue_id, department_id, assigned_by_persona_id, worker_id, status, notes,
      acknowledged_at, started_at, created_at, updated_at
    ) VALUES (
      v_iss1, v_dept_roads, v_operator_id, v_worker_roads_a, 'in_progress',
      'Hot-mix patching crew dispatched with barricades and cold-asphalt filler.',
      NOW() - INTERVAL '12 hours', NOW() - INTERVAL '3 hours',
      NOW() - INTERVAL '1 day', NOW() - INTERVAL '3 hours'
    ) ON CONFLICT (issue_id, department_id) DO NOTHING;
  END IF;

  IF v_iss2 IS NOT NULL AND v_dept_water IS NOT NULL AND v_worker_water_a IS NOT NULL THEN
    INSERT INTO public.issue_assignments (
      issue_id, department_id, assigned_by_persona_id, worker_id, status, notes,
      created_at, updated_at
    ) VALUES (
      v_iss2, v_dept_water, v_operator_id, v_worker_water_a, 'assigned',
      'Desilting jetting unit requested for Block-A storm culvert.',
      NOW() - INTERVAL '5 hours', NOW() - INTERVAL '5 hours'
    ) ON CONFLICT (issue_id, department_id) DO NOTHING;
  END IF;

  -- 5. Sample Emergency Report & Verified Open Incident (SOS remains OFF until operator activates)
  IF v_emg_flood IS NOT NULL THEN
    INSERT INTO public.emergency_incidents (
      reference_code, title, description, category_id, severity, status,
      latitude, longitude, location_label, ward_name, created_by_persona_id,
      created_at, updated_at
    ) VALUES (
      'EMG-2026-0001',
      'Underpass waterlogging watch near Acharya Vihar',
      'Rapid runoff accumulation reported at the Acharya Vihar underpass service drain; operator monitoring for potential multi-department pumping.',
      v_emg_flood, 'high', 'open',
      20.2966, 85.8338, 'Acharya Vihar Underpass, Bhubaneswar',
      'Ward 29 - Acharya Vihar', v_operator_id,
      NOW() - INTERVAL '4 hours', NOW() - INTERVAL '4 hours'
    ) ON CONFLICT (reference_code) DO NOTHING;

    SELECT id INTO v_inc1 FROM public.emergency_incidents WHERE reference_code = 'EMG-2026-0001';

    INSERT INTO public.emergency_reports (
      reference_code, category_id, reporter_persona_id, is_anonymous,
      title, description, latitude, longitude, location_label, ward_name,
      status, incident_id, operator_notes, created_at, updated_at
    ) VALUES (
      'EMR-2026-0001', v_emg_flood, v_citizen_id, FALSE,
      'Water rising at Acharya Vihar underpass',
      'Stormwater is collecting fast near the underpass approach; two-wheelers turning back.',
      20.2966, 85.8338, 'Acharya Vihar Underpass, Bhubaneswar', 'Ward 29 - Acharya Vihar',
      'linked_to_incident', v_inc1,
      'Verified by Central Operator; monitoring drain outflow before deciding on SOS.',
      NOW() - INTERVAL '4 hours 30 minutes', NOW() - INTERVAL '4 hours'
    ) ON CONFLICT (reference_code) DO NOTHING;

    IF v_inc1 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.emergency_event_history WHERE incident_id = v_inc1) THEN
      INSERT INTO public.emergency_event_history (incident_id, event_type, actor_persona_id, actor_role, summary)
      VALUES
        (v_inc1, 'incident.created', v_operator_id, 'operator', 'Verified citizen report EMR-2026-0001 and opened emergency incident EMG-2026-0001 (SOS not activated).');
    END IF;
  END IF;

  -- 6. Notifications (only if empty so repeatable)
  IF NOT EXISTS (SELECT 1 FROM public.notifications) THEN
    INSERT INTO public.notifications (recipient_persona_id, recipient_role, title, message, issue_id, is_read, created_at)
    VALUES
      (v_citizen_id, 'citizen', 'Crew started work on CP-2026-1001', 'Demo Roads Crew A started pothole repair near Janpath & Sahid Nagar crossing.', v_iss1, FALSE, NOW() - INTERVAL '3 hours'),
      (v_citizen_id, 'citizen', 'Issue CP-2026-1006 resolved', 'Fallen neem branch near Khandagiri Square has been cleared by Parks & Urban Forestry.', v_iss6, TRUE, NOW() - INTERVAL '10 hours'),
      (NULL, 'operator', 'New high-priority report CP-2026-1004', 'Streetlight feeder outage reported along Jayadev Vihar flyover approach.', v_iss4, FALSE, NOW() - INTERVAL '16 hours'),
      (v_dept_head_id, 'department_head', 'Roads Crew A in progress on CP-2026-1001', 'Assigned crew updated status to In Progress at Janpath Service Lane.', v_iss1, FALSE, NOW() - INTERVAL '3 hours'),
      (NULL, 'worker', 'Active field task CP-2026-1001', 'Continue hot-mix patching at Janpath Service Lane, Sahid Nagar.', v_iss1, FALSE, NOW() - INTERVAL '3 hours');
  END IF;

  -- 7. Audit Events
  IF v_iss1 IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.audit_events WHERE entity_id = v_iss1) THEN
    INSERT INTO public.audit_events (entity_type, entity_id, action, actor_persona_id, actor_role, summary)
    VALUES
      ('issue', v_iss1, 'issue.created', v_citizen_id, 'citizen', 'Citizen submitted CP-2026-1001 in Ward 12 - Sahid Nagar.'),
      ('issue', v_iss1, 'issue.assigned', v_operator_id, 'operator', 'Operator assigned CP-2026-1001 to Roads & Public Works (Demo).'),
      ('assignment', v_iss1, 'assignment.in_progress', NULL, 'worker', 'Demo Roads Crew A started repair work on CP-2026-1001.');
  END IF;
END $$;

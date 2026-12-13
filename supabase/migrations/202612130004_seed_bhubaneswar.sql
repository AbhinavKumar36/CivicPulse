-- CivicPulse / CivicLens — Idempotent Synthetic Bhubaneswar Demo Seed
-- 5 Departments, 7 Issue Categories, 5 Emergency Categories, 4 Demo Personas, 15 Synthetic Staff

INSERT INTO public.departments (code, name, description, is_demo_seed)
VALUES
  ('ROADS', 'Roads & Public Works (Demo)', 'Road resurfacing, potholes, footpaths, and street signage maintenance.', TRUE),
  ('SANITATION', 'Sanitation & Solid Waste (Demo)', 'Waste collection, bin clearance, and public cleanliness operations.', TRUE),
  ('WATER', 'Water Supply & Drainage (Demo)', 'Water pipeline repairs, storm drains, and waterlogging response.', TRUE),
  ('LIGHTING', 'Street Lighting & Electrical (Demo)', 'Streetlight repair, feeder pillars, and electrical hazard mitigation.', TRUE),
  ('PARKS', 'Parks & Urban Forestry (Demo)', 'Treefall clearance, median greenery, and municipal park upkeep.', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.issue_categories (code, name, description, default_department_id, default_priority, is_demo_seed)
SELECT c.code, c.name, c.description, d.id, c.default_priority, TRUE
FROM (VALUES
  ('POTHOLE', 'Pothole & Road Damage', 'Damaged carriageway, sunken patches, or broken footpaths.', 'ROADS', 'high'),
  ('GARBAGE', 'Garbage & Waste Overflow', 'Uncollected waste, overflowing bins, or illegal dumping.', 'SANITATION', 'medium'),
  ('WATER_LEAK', 'Water Pipe Leak', 'Burst supply lines, leaking valves, or contaminated supply.', 'WATER', 'high'),
  ('DRAINAGE', 'Blocked Drain / Waterlogging', 'Clogged storm drains or stagnant floodwater on streets.', 'WATER', 'high'),
  ('STREETLIGHT', 'Streetlight Outage', 'Dark street segments, flickering lamps, or damaged poles.', 'LIGHTING', 'medium'),
  ('FALLEN_TREE', 'Fallen Tree / Obstruction', 'Uprooted trees or branches blocking roads and power lines.', 'PARKS', 'critical'),
  ('OTHER_CIVIC', 'Other Municipal Issue', 'General civic maintenance request requiring operator triage.', 'ROADS', 'low')
) AS c(code, name, description, dept_code, default_priority)
JOIN public.departments d ON d.code = c.dept_code
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.emergency_categories (code, name, description, default_severity, required_skills_csv, is_demo_seed)
VALUES
  ('FLASH_FLOOD', 'Severe Flash Flood / Urban Inundation', 'Rapidly rising floodwaters threatening homes, roads, or substations.', 'critical', 'water_pumping,drainage,rescue_support', TRUE),
  ('BUILDING_COLLAPSE', 'Structural Collapse / Debris Trap', 'Wall, bridge, or building collapse requiring multi-department cordon and clearance.', 'catastrophic', 'heavy_clearance,structural_cordon,rescue_support', TRUE),
  ('LIVE_WIRE_HAZARD', 'Downed Live Electrical Line', 'Exposed high-voltage cables or sparking feeder pillars in public areas.', 'critical', 'electrical_isolation,traffic_cordon', TRUE),
  ('MAJOR_ROAD_BLOCKAGE', 'Critical Arterial Road Blockage', 'Major arterial road completely blocked by treefall, sinkhole, or accident debris.', 'high', 'heavy_clearance,tree_cutting,traffic_cordon', TRUE),
  ('GAS_OR_HAZMAT_LEAK', 'Suspected Gas / Chemical Leak', 'Hazardous fumes, pipeline rupture, or chemical spill requiring area isolation.', 'critical', 'hazmat_cordon,water_shutoff,electrical_isolation', TRUE)
ON CONFLICT (code) DO NOTHING;

INSERT INTO public.demo_personas (role, display_name, handle, department_id, ward_name, is_active, is_demo_seed)
SELECT p.role, p.display_name, p.handle, d.id, p.ward_name, TRUE, TRUE
FROM (VALUES
  ('citizen', 'Demo Citizen (Sahid Nagar)', 'demo.citizen', NULL, 'Ward 12 - Sahid Nagar'),
  ('operator', 'Demo Central Operator', 'demo.operator', NULL, 'BMC Central Command'),
  ('department_head', 'Demo Dept Head (Roads)', 'demo.dept.roads', 'ROADS', 'Bhubaneswar Pilot'),
  ('worker', 'Demo Field Worker (Roads Crew A)', 'demo.worker.roads', 'ROADS', 'Zone 1 - Central')
) AS p(role, display_name, handle, dept_code, ward_name)
LEFT JOIN public.departments d ON d.code = p.dept_code
ON CONFLICT (handle) DO NOTHING;

-- 15 Synthetic Staff Profiles (1 head + 2 field crews per department)
DO $$
DECLARE
  v_dept RECORD;
  v_head_persona UUID;
  v_worker_persona UUID;
  v_lat DOUBLE PRECISION;
  v_lng DOUBLE PRECISION;
  v_loc TEXT;
  v_skills TEXT;
  v_idx INTEGER;
  v_crew TEXT;
BEGIN
  SELECT id INTO v_head_persona FROM public.demo_personas WHERE handle = 'demo.dept.roads';
  SELECT id INTO v_worker_persona FROM public.demo_personas WHERE handle = 'demo.worker.roads';

  FOR v_dept IN SELECT * FROM public.departments LOOP
    IF NOT EXISTS (SELECT 1 FROM public.staff_profiles WHERE department_id = v_dept.id AND staff_role = 'head') THEN
      INSERT INTO public.staff_profiles (persona_id, department_id, name, staff_role, designation, is_available, is_demo_seed)
      VALUES (
        CASE WHEN v_dept.code = 'ROADS' THEN v_head_persona ELSE NULL END,
        v_dept.id, 'Demo ' || INITCAP(v_dept.code) || ' Head', 'head',
        'Department Head - ' || v_dept.name, TRUE, TRUE
      );
    END IF;

    IF v_dept.code = 'ROADS' THEN v_lat := 20.2890; v_lng := 85.8420; v_loc := 'Demo Yard - Sahid Nagar'; v_skills := 'heavy_clearance,road_repair,traffic_cordon';
    ELSIF v_dept.code = 'SANITATION' THEN v_lat := 20.2730; v_lng := 85.8390; v_loc := 'Demo Depot - Unit 3'; v_skills := 'debris_clearance,sanitation_response';
    ELSIF v_dept.code = 'WATER' THEN v_lat := 20.2980; v_lng := 85.8260; v_loc := 'Demo Pump Station - Jayadev Vihar'; v_skills := 'water_pumping,drainage,water_shutoff';
    ELSIF v_dept.code = 'LIGHTING' THEN v_lat := 20.2670; v_lng := 85.8440; v_loc := 'Demo Substation - Master Canteen'; v_skills := 'electrical_isolation,lighting_repair';
    ELSE v_lat := 20.3120; v_lng := 85.8220; v_loc := 'Demo Nursery - Chandrasekharpur'; v_skills := 'tree_cutting,heavy_clearance,rescue_support';
    END IF;

    FOR v_idx IN 0..1 LOOP
      v_crew := CASE WHEN v_idx = 0 THEN 'Crew A' ELSE 'Crew B' END;
      IF NOT EXISTS (SELECT 1 FROM public.staff_profiles WHERE department_id = v_dept.id AND name = 'Demo ' || INITCAP(v_dept.code) || ' ' || v_crew) THEN
        INSERT INTO public.staff_profiles (
          persona_id, department_id, name, staff_role, designation, is_available,
          skills_csv, base_latitude, base_longitude, base_location_label, is_demo_seed
        ) VALUES (
          CASE WHEN v_dept.code = 'ROADS' AND v_idx = 0 THEN v_worker_persona ELSE NULL END,
          v_dept.id, 'Demo ' || INITCAP(v_dept.code) || ' ' || v_crew, 'worker',
          'Field Technician (' || v_crew || ')', TRUE,
          v_skills,
          v_lat + CASE WHEN v_idx = 1 THEN 0.018 ELSE 0.0 END,
          v_lng + CASE WHEN v_idx = 1 THEN 0.015 ELSE 0.0 END,
          v_loc || ' (Simulated Demo Location)',
          TRUE
        );
      END IF;
    END LOOP;
  END LOOP;
END $$;

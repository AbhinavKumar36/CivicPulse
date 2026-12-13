"""Repeatable synthetic demonstration seed script for Civic Pulse (Bhubaneswar Pilot)."""

import sys
from pathlib import Path

# Ensure backend root is on sys.path when invoked as `python scripts/seed_database.py`
BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database.session import SessionLocal, init_db
from app.models.domain import (
    DemoPersona,
    DemoSession,
    Department,
    EmergencyCategory,
    IssueCategory,
    StaffProfile,
)

DEMO_DEPARTMENTS = [
    {
        "code": "ROADS",
        "name": "Roads & Public Works (Demo)",
        "description": "Road resurfacing, potholes, footpaths, and street signage maintenance.",
    },
    {
        "code": "SANITATION",
        "name": "Sanitation & Solid Waste (Demo)",
        "description": "Waste collection, bin clearance, and public cleanliness operations.",
    },
    {
        "code": "WATER",
        "name": "Water Supply & Drainage (Demo)",
        "description": "Water pipeline repairs, storm drains, and waterlogging response.",
    },
    {
        "code": "LIGHTING",
        "name": "Street Lighting & Electrical (Demo)",
        "description": "Streetlight repair, feeder pillars, and electrical hazard mitigation.",
    },
    {
        "code": "PARKS",
        "name": "Parks & Urban Forestry (Demo)",
        "description": "Treefall clearance, median greenery, and municipal park upkeep.",
    },
]

DEMO_CATEGORIES = [
    {
        "code": "POTHOLE",
        "name": "Pothole & Road Damage",
        "description": "Damaged carriageway, sunken patches, or broken footpaths.",
        "dept_code": "ROADS",
        "default_priority": "high",
    },
    {
        "code": "GARBAGE",
        "name": "Garbage & Waste Overflow",
        "description": "Uncollected waste, overflowing bins, or illegal dumping.",
        "dept_code": "SANITATION",
        "default_priority": "medium",
    },
    {
        "code": "WATER_LEAK",
        "name": "Water Pipe Leak",
        "description": "Burst supply lines, leaking valves, or contaminated supply.",
        "dept_code": "WATER",
        "default_priority": "high",
    },
    {
        "code": "DRAINAGE",
        "name": "Blocked Drain / Waterlogging",
        "description": "Clogged storm drains or stagnant floodwater on streets.",
        "dept_code": "WATER",
        "default_priority": "high",
    },
    {
        "code": "STREETLIGHT",
        "name": "Streetlight Outage",
        "description": "Dark street segments, flickering lamps, or damaged poles.",
        "dept_code": "LIGHTING",
        "default_priority": "medium",
    },
    {
        "code": "FALLEN_TREE",
        "name": "Fallen Tree / Obstruction",
        "description": "Uprooted trees or branches blocking roads and power lines.",
        "dept_code": "PARKS",
        "default_priority": "critical",
    },
    {
        "code": "OTHER_CIVIC",
        "name": "Other Municipal Issue",
        "description": "General civic maintenance request requiring operator triage.",
        "dept_code": "ROADS",
        "default_priority": "low",
    },
]

DEMO_EMERGENCY_CATEGORIES = [
    {
        "code": "FLASH_FLOOD",
        "name": "Severe Flash Flood / Urban Inundation",
        "description": "Rapidly rising floodwaters threatening homes, roads, or substations.",
        "default_severity": "critical",
        "required_skills_csv": "water_pumping,drainage,rescue_support",
    },
    {
        "code": "BUILDING_COLLAPSE",
        "name": "Structural Collapse / Debris Trap",
        "description": "Wall, bridge, or building collapse requiring multi-department cordon and clearance.",
        "default_severity": "catastrophic",
        "required_skills_csv": "heavy_clearance,structural_cordon,rescue_support",
    },
    {
        "code": "LIVE_WIRE_HAZARD",
        "name": "Downed Live Electrical Line",
        "description": "Exposed high-voltage cables or sparking feeder pillars in public areas.",
        "default_severity": "critical",
        "required_skills_csv": "electrical_isolation,traffic_cordon",
    },
    {
        "code": "MAJOR_ROAD_BLOCKAGE",
        "name": "Critical Arterial Road Blockage",
        "description": "Major arterial road completely blocked by treefall, sinkhole, or accident debris.",
        "default_severity": "high",
        "required_skills_csv": "heavy_clearance,tree_cutting,traffic_cordon",
    },
    {
        "code": "GAS_OR_HAZMAT_LEAK",
        "name": "Suspected Gas / Chemical Leak",
        "description": "Hazardous fumes, pipeline rupture, or chemical spill requiring area isolation.",
        "default_severity": "critical",
        "required_skills_csv": "hazmat_cordon,water_shutoff,electrical_isolation",
    },
]

DEPT_STATION_COORDS = {
    "ROADS": (20.2890, 85.8420, "Demo Yard - Sahid Nagar", "heavy_clearance,road_repair,traffic_cordon"),
    "SANITATION": (20.2730, 85.8390, "Demo Depot - Unit 3", "debris_clearance,sanitation_response"),
    "WATER": (20.2980, 85.8260, "Demo Pump Station - Jayadev Vihar", "water_pumping,drainage,water_shutoff"),
    "LIGHTING": (20.2670, 85.8440, "Demo Substation - Master Canteen", "electrical_isolation,lighting_repair"),
    "PARKS": (20.3120, 85.8220, "Demo Nursery - Chandrasekharpur", "tree_cutting,heavy_clearance,rescue_support"),
}


def seed_database(db: Session) -> dict[str, int]:
    """Idempotently seed synthetic Bhubaneswar demo departments, categories, personas, and staff."""
    created_counts = {
        "departments": 0,
        "categories": 0,
        "emergency_categories": 0,
        "personas": 0,
        "staff": 0,
    }

    dept_by_code: dict[str, Department] = {}
    for dept_data in DEMO_DEPARTMENTS:
        dept = db.scalar(select(Department).where(Department.code == dept_data["code"]))
        if not dept:
            dept = Department(
                code=dept_data["code"],
                name=dept_data["name"],
                description=dept_data["description"],
                is_demo_seed=True,
            )
            db.add(dept)
            db.flush()
            created_counts["departments"] += 1
        dept_by_code[dept.code] = dept

    for cat_data in DEMO_CATEGORIES:
        cat = db.scalar(select(IssueCategory).where(IssueCategory.code == cat_data["code"]))
        if not cat:
            cat = IssueCategory(
                code=cat_data["code"],
                name=cat_data["name"],
                description=cat_data["description"],
                default_department_id=dept_by_code[cat_data["dept_code"]].id,
                default_priority=cat_data["default_priority"],
                is_demo_seed=True,
            )
            db.add(cat)
            created_counts["categories"] += 1

    persona_specs = [
        {
            "role": "citizen",
            "display_name": "Demo Citizen (Sahid Nagar)",
            "handle": "demo.citizen",
            "department_id": None,
            "ward_name": "Ward 12 - Sahid Nagar",
        },
        {
            "role": "operator",
            "display_name": "Demo Central Operator",
            "handle": "demo.operator",
            "department_id": None,
            "ward_name": "BMC Central Command",
        },
        {
            "role": "department_head",
            "display_name": "Demo Dept Head (Roads)",
            "handle": "demo.dept.roads",
            "department_id": dept_by_code["ROADS"].id,
            "ward_name": "Bhubaneswar Pilot",
        },
        {
            "role": "worker",
            "display_name": "Demo Field Worker (Roads Crew A)",
            "handle": "demo.worker.roads",
            "department_id": dept_by_code["ROADS"].id,
            "ward_name": "Zone 1 - Central",
        },
    ]

    persona_by_handle: dict[str, DemoPersona] = {}
    for p_spec in persona_specs:
        persona = db.scalar(select(DemoPersona).where(DemoPersona.handle == p_spec["handle"]))
        if not persona:
            persona = DemoPersona(
                role=p_spec["role"],
                display_name=p_spec["display_name"],
                handle=p_spec["handle"],
                department_id=p_spec["department_id"],
                ward_name=p_spec["ward_name"],
                is_active=True,
                is_demo_seed=True,
            )
            db.add(persona)
            db.flush()
            created_counts["personas"] += 1
        persona_by_handle[persona.handle] = persona

    # Seed synthetic staff (1 head + 2 field workers per department)
    for code, dept in dept_by_code.items():
        head_name = f"Demo {code.title()} Head"
        head_existing = db.scalar(
            select(StaffProfile).where(
                StaffProfile.department_id == dept.id,
                StaffProfile.name == head_name,
            )
        )
        if not head_existing:
            head_persona = persona_by_handle["demo.dept.roads"] if code == "ROADS" else None
            db.add(
                StaffProfile(
                    persona_id=head_persona.id if head_persona else None,
                    department_id=dept.id,
                    name=head_name,
                    staff_role="head",
                    designation=f"Department Head - {dept.name}",
                    is_available=True,
                    is_demo_seed=True,
                )
            )
            created_counts["staff"] += 1

        for idx, crew_label in enumerate(("Crew A", "Crew B")):
            worker_name = f"Demo {code.title()} {crew_label}"
            lat, lng, loc_label, skills = DEPT_STATION_COORDS.get(
                code, (20.2961, 85.8245, "Demo Central Yard", "general_response")
            )
            # Offset Crew B slightly so distance ranking differentiates crews
            w_lat = lat + (0.018 if idx == 1 else 0.0)
            w_lng = lng + (0.015 if idx == 1 else 0.0)

            worker_existing = db.scalar(
                select(StaffProfile).where(
                    StaffProfile.department_id == dept.id,
                    StaffProfile.name == worker_name,
                )
            )
            if not worker_existing:
                worker_persona = (
                    persona_by_handle["demo.worker.roads"]
                    if (code == "ROADS" and crew_label == "Crew A")
                    else None
                )
                db.add(
                    StaffProfile(
                        persona_id=worker_persona.id if worker_persona else None,
                        department_id=dept.id,
                        name=worker_name,
                        staff_role="worker",
                        designation=f"Field Technician ({crew_label})",
                        is_available=True,
                        skills_csv=skills,
                        base_latitude=w_lat,
                        base_longitude=w_lng,
                        base_location_label=f"{loc_label} (Simulated Demo Location)",
                        is_demo_seed=True,
                    )
                )
                created_counts["staff"] += 1
            else:
                if not worker_existing.skills_csv:
                    worker_existing.skills_csv = skills
                if worker_existing.base_latitude is None:
                    worker_existing.base_latitude = w_lat
                    worker_existing.base_longitude = w_lng
                    worker_existing.base_location_label = f"{loc_label} (Simulated Demo Location)"

    # Seed Emergency Categories
    for ecat in DEMO_EMERGENCY_CATEGORIES:
        existing_ecat = db.scalar(
            select(EmergencyCategory).where(EmergencyCategory.code == ecat["code"])
        )
        if not existing_ecat:
            db.add(
                EmergencyCategory(
                    code=ecat["code"],
                    name=ecat["name"],
                    description=ecat["description"],
                    default_severity=ecat["default_severity"],
                    required_skills_csv=ecat["required_skills_csv"],
                    is_demo_seed=True,
                )
            )
            created_counts["emergency_categories"] += 1

    # Ensure default demo session exists
    default_session = db.scalar(select(DemoSession).where(DemoSession.session_key == "default"))
    if not default_session and "demo.citizen" in persona_by_handle:
        db.add(
            DemoSession(
                session_key="default",
                active_persona_id=persona_by_handle["demo.citizen"].id,
            )
        )

    db.commit()
    return created_counts


def main() -> None:
    init_db()
    with SessionLocal() as db:
        counts = seed_database(db)
        print(f"Seed complete (synthetic demo data): {counts}")


if __name__ == "__main__":
    main()

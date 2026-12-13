import math
import re
from typing import Any

from sqlalchemy import select
from sqlalchemy.orm import Session, selectinload

from app.models.domain import (
    EmergencyCategory,
    EmergencyIncident,
    Issue,
    IssueAssignment,
    IssueCategory,
    ResponderDispatch,
    StaffProfile,
)

PRIORITY_WEIGHTS: dict[str, float] = {
    "human_safety_risk": 0.25,
    "damage_severity": 0.15,
    "urgency": 0.15,
    "population_affected": 0.15,
    "infrastructure_disruption": 0.15,
    "recurrence": 0.10,
    "evidence_confidence": 0.05,
}

CATEGORY_BASELINES: dict[str, dict[str, float]] = {
    "FALLEN_TREE": {"safety": 0.9, "damage": 0.75, "urgency": 0.9, "infra": 0.85},
    "WATER_LEAK": {"safety": 0.65, "damage": 0.75, "urgency": 0.8, "infra": 0.8},
    "DRAINAGE": {"safety": 0.7, "damage": 0.7, "urgency": 0.75, "infra": 0.75},
    "POTHOLE": {"safety": 0.75, "damage": 0.65, "urgency": 0.7, "infra": 0.7},
    "STREETLIGHT": {"safety": 0.65, "damage": 0.4, "urgency": 0.55, "infra": 0.5},
    "GARBAGE": {"safety": 0.45, "damage": 0.35, "urgency": 0.5, "infra": 0.35},
    "OTHER_CIVIC": {"safety": 0.3, "damage": 0.3, "urgency": 0.35, "infra": 0.3},
}

PRIORITY_NUMERIC = {"low": 1, "medium": 2, "high": 3, "critical": 4}


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = math.radians(lat2 - lat1)
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.atan2(math.sqrt(a), math.sqrt(1 - a))


def _tokenize(text: str) -> set[str]:
    return {w for w in re.findall(r"[a-z0-9]+", text.lower()) if len(w) > 2}


def text_similarity(a: str, b: str) -> float:
    ta, tb = _tokenize(a), _tokenize(b)
    if not ta or not tb:
        return 0.0
    return len(ta & tb) / len(ta | tb)


def compute_issue_priority(
    db: Session,
    *,
    category: IssueCategory,
    title: str,
    description: str,
    latitude: float,
    longitude: float,
    support_count: int = 1,
    evidence_count: int = 0,
    exclude_issue_id: str | None = None,
    weights: dict[str, float] | None = None,
) -> dict[str, Any]:
    w = weights or PRIORITY_WEIGHTS
    base = CATEGORY_BASELINES.get(
        category.code, {"safety": 0.45, "damage": 0.45, "urgency": 0.45, "infra": 0.45}
    )
    combined_text = f"{title} {description}".lower()

    safety_boost = 0.2 if any(k in combined_text for k in ("accident", "injury", "live", "child", "school", "hospital", "collapse", "spark", "deep")) else 0.0
    urgency_boost = 0.2 if any(k in combined_text for k in ("urgent", "blocked", "flood", "burst", "overflow", "immediate")) else 0.0

    # Recurrence: count nearby issues of same category within 1.5 km
    same_cat_issues = db.scalars(
        select(Issue).where(Issue.category_id == category.id, Issue.status != "duplicate")
    ).all()
    nearby_recurrence = 0
    for other in same_cat_issues:
        if exclude_issue_id and other.id == exclude_issue_id:
            continue
        if haversine_km(latitude, longitude, other.latitude, other.longitude) <= 1.5:
            nearby_recurrence += 1

    raw_factors = {
        "human_safety_risk": min(1.0, base["safety"] + safety_boost),
        "damage_severity": base["damage"],
        "urgency": min(1.0, base["urgency"] + urgency_boost),
        "population_affected": min(1.0, 0.35 + (support_count - 1) * 0.15),
        "infrastructure_disruption": base["infra"],
        "recurrence": min(1.0, nearby_recurrence * 0.25),
        "evidence_confidence": 1.0 if evidence_count > 0 else 0.3,
    }

    factors_detail: dict[str, dict[str, float]] = {}
    total_score = 0.0
    for key, raw in raw_factors.items():
        weight = w.get(key, 0.0)
        contrib = round(raw * weight * 100, 2)
        total_score += contrib
        factors_detail[key] = {
            "raw": round(raw, 2),
            "weight": weight,
            "contribution": contrib,
        }

    score = round(min(100.0, total_score), 1)
    if score >= 78:
        level = "critical"
    elif score >= 60:
        level = "high"
    elif score >= 40:
        level = "medium"
    else:
        level = "low"

    explanation = (
        f"Score {score}/100 ({level.upper()}) for {category.name}: "
        f"safety={raw_factors['human_safety_risk']:.2f}, "
        f"urgency={raw_factors['urgency']:.2f}, "
        f"nearby_recurrence={nearby_recurrence}, "
        f"evidence_items={evidence_count}."
    )
    return {
        "priority": level,
        "score": score,
        "factors": factors_detail,
        "explanation": explanation,
    }


def find_duplicate_candidates(db: Session, issue: Issue, max_km: float = 2.0) -> list[dict[str, Any]]:
    candidates = db.scalars(
        select(Issue)
        .options(
            selectinload(Issue.category),
            selectinload(Issue.department),
            selectinload(Issue.evidence_items),
        )
        .where(
            Issue.id != issue.id,
            Issue.category_id == issue.category_id,
            Issue.status != "duplicate",
        )
    ).all()

    scored: list[tuple[float, Issue, float, float]] = []
    for cand in candidates:
        dist = haversine_km(issue.latitude, issue.longitude, cand.latitude, cand.longitude)
        if dist > max_km:
            continue
        sim = text_similarity(f"{issue.title} {issue.description}", f"{cand.title} {cand.description}")
        dist_score = max(0.0, 1.0 - (dist / max_km))
        combined = round(0.6 * dist_score + 0.4 * sim, 3)
        scored.append((combined, cand, round(dist, 3), round(sim, 3)))

    scored.sort(key=lambda x: x[0], reverse=True)
    return [
        {
            "issue": cand,
            "similarity_score": combined,
            "distance_km": dist,
            "text_similarity": sim,
        }
        for combined, cand, dist, sim in scored[:5]
    ]


def detect_civic_hotspots(db: Session, radius_km: float = 1.2) -> list[dict[str, Any]]:
    unresolved = db.scalars(
        select(Issue)
        .options(selectinload(Issue.category), selectinload(Issue.reports))
        .where(Issue.status.notin_(["resolved", "closed", "duplicate"]))
    ).all()

    clusters: list[list[Issue]] = []
    visited: set[str] = set()

    for issue in unresolved:
        if issue.id in visited:
            continue
        visited.add(issue.id)
        cluster = [issue]
        for other in unresolved:
            if other.id in visited:
                continue
            if haversine_km(issue.latitude, issue.longitude, other.latitude, other.longitude) <= radius_km:
                visited.add(other.id)
                cluster.append(other)
        clusters.append(cluster)

    hotspots: list[dict[str, Any]] = []
    for idx, cluster in enumerate(clusters, start=1):
        center_lat = round(sum(i.latitude for i in cluster) / len(cluster), 6)
        center_lng = round(sum(i.longitude for i in cluster) / len(cluster), 6)
        total_reports = sum(max(1, len(i.reports)) for i in cluster)
        categories = sorted({i.category.name for i in cluster if i.category})
        avg_num = sum(PRIORITY_NUMERIC.get(i.priority, 2) for i in cluster) / len(cluster)
        avg_priority = (
            "critical" if avg_num >= 3.5 else "high" if avg_num >= 2.5 else "medium" if avg_num >= 1.5 else "low"
        )
        avg_score = round(
            sum((i.priority_score or 50.0) for i in cluster) / len(cluster), 1
        )
        hotspots.append(
            {
                "hotspot_id": f"HS-BBSR-{idx:03d}",
                "center_latitude": center_lat,
                "center_longitude": center_lng,
                "distinct_issues": len(cluster),
                "independent_reports": total_reports,
                "categories": categories,
                "average_priority": avg_priority,
                "average_priority_score": avg_score,
                "recurrence_level": "recurring" if len(cluster) >= 2 else "isolated",
                "issue_ids": [i.id for i in cluster],
                "location_sample": cluster[0].location_label or cluster[0].ward_name or "Bhubaneswar",
            }
        )

    hotspots.sort(key=lambda h: (h["distinct_issues"], h["average_priority_score"]), reverse=True)
    return hotspots


def rank_responders_for_incident(
    db: Session, incident: EmergencyIncident, department_id: str | None = None
) -> list[dict[str, Any]]:
    category = db.get(EmergencyCategory, incident.category_id)
    required_skills = {
        s.strip() for s in (category.required_skills_csv if category else "").split(",") if s.strip()
    }

    stmt = select(StaffProfile).options(selectinload(StaffProfile.department)).where(StaffProfile.staff_role == "worker")
    if department_id:
        stmt = stmt.where(StaffProfile.department_id == department_id)
    workers = db.scalars(stmt).all()

    ranked: list[dict[str, Any]] = []
    for w in workers:
        active_civic = len(
            db.scalars(
                select(IssueAssignment.id).where(
                    IssueAssignment.worker_id == w.id,
                    IssueAssignment.status.in_(["assigned", "acknowledged", "in_progress"]),
                )
            ).all()
        )
        active_emg = len(
            db.scalars(
                select(ResponderDispatch.id).where(
                    ResponderDispatch.worker_id == w.id,
                    ResponderDispatch.status.in_(["dispatched", "acknowledged", "en_route", "on_scene"]),
                )
            ).all()
        )
        workload = active_civic + active_emg

        worker_skills = {s.strip() for s in (w.skills_csv or "").split(",") if s.strip()}
        if required_skills:
            skill_overlap = len(required_skills & worker_skills) / len(required_skills)
        else:
            skill_overlap = 0.5

        if w.base_latitude is not None and w.base_longitude is not None:
            dist_km = round(haversine_km(incident.latitude, incident.longitude, w.base_latitude, w.base_longitude), 2)
        else:
            dist_km = 5.0

        dist_score = max(0.0, 1.0 - (dist_km / 15.0))
        avail_score = 1.0 if w.is_available else 0.0
        workload_penalty = min(0.5, workload * 0.15)
        match_score = round(
            max(0.0, (0.35 * dist_score + 0.35 * skill_overlap + 0.30 * avail_score - workload_penalty) * 100),
            1,
        )

        ranked.append(
            {
                "worker_id": w.id,
                "worker_name": w.name,
                "department_id": w.department_id,
                "department_name": w.department.name if w.department else "",
                "designation": w.designation,
                "is_available": w.is_available,
                "skills": sorted(worker_skills),
                "matched_skills": sorted(required_skills & worker_skills),
                "distance_km": dist_km,
                "active_workload": workload,
                "match_score": match_score,
                "base_location_label": w.base_location_label or "Simulated Demo Station Location",
                "location_is_simulated": True,
            }
        )

    ranked.sort(key=lambda r: r["match_score"], reverse=True)
    return ranked

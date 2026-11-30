import hashlib
import json
import logging
import re
from datetime import datetime, timezone
from typing import Any, Dict, Optional, Set, Tuple

import httpx
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.models.assistance_request import AssistanceRequest
from backend.app.models.intake_triage import TriageCase
from backend.app.models.response_zone import ResponseZone
from backend.app.models.warning import Warning
from backend.app.services.analytics_service import compute_zone_metrics

logger = logging.getLogger("crisisbridge.ai.brief")


def compute_situation_metrics(db: Session, include_drill: bool = False) -> Dict[str, Any]:
    """
    Computes deterministic operational metrics from analytics_service and triage_cases.
    Excludes drill cases unless include_drill=True.
    """
    active_warnings = db.query(Warning).filter(Warning.status == "Active").count()
    zones = db.query(ResponseZone).all()
    wta_scores = []
    critical_zones = 0
    gap_zones = 0
    surge_zones = 0
    for z in zones:
        m = compute_zone_metrics(z, db)
        wta_scores.append(m["wta_score"])
        st = (m["situation_status"] or "").lower()
        if "critical" in st:
            critical_zones += 1
        if "gap" in st:
            gap_zones += 1
        if "surge" in st:
            surge_zones += 1

    avg_wta = round(sum(wta_scores) / len(wta_scores), 1) if wta_scores else 0.0
    pending_assistance = db.query(AssistanceRequest).filter(AssistanceRequest.status != "Resolved").count()

    triage_q = db.query(TriageCase)
    if not include_drill:
        triage_q = triage_q.filter(TriageCase.is_drill == False)
    triage_cases = triage_q.all()

    open_triage = sum(1 for c in triage_cases if c.status != "resolved")
    life_safety_open = sum(1 for c in triage_cases if c.life_safety_flagged and c.status != "resolved")
    needs_review_count = sum(1 for c in triage_cases if c.status == "needs_review")

    return {
        "active_warnings": active_warnings,
        "total_zones": len(zones),
        "average_wta_score": avg_wta,
        "critical_zones": critical_zones,
        "gap_zones": gap_zones,
        "surge_zones": surge_zones,
        "pending_assistance_requests": pending_assistance,
        "triage_total_cases": len(triage_cases),
        "triage_open_cases": open_triage,
        "triage_life_safety_open": life_safety_open,
        "triage_needs_review": needs_review_count,
        "include_drill": include_drill,
    }


def _allowed_numbers_from_metrics(metrics: Dict[str, Any]) -> Set[str]:
    allowed: Set[str] = set()
    for val in metrics.values():
        if isinstance(val, bool):
            continue
        if isinstance(val, (int, float)):
            allowed.add(str(val))
            if float(val).is_integer():
                allowed.add(str(int(val)))
            else:
                allowed.add(f"{val:.1f}")
    return allowed


def validate_brief_numbers(narrative: str, metrics: Dict[str, Any]) -> Tuple[bool, Optional[str]]:
    """Ensures every number in the generated narrative exists in the computed metrics."""
    if not narrative or not narrative.strip():
        return False, "Narrative is empty."
    allowed = _allowed_numbers_from_metrics(metrics)
    found = re.findall(r"\b\d+(?:\.\d+)?\b", narrative)
    invented = [n for n in found if n not in allowed]
    if invented:
        return False, f"Rejected ungrounded numbers in brief: {invented}"
    return True, None


def _deterministic_brief(metrics: Dict[str, Any]) -> str:
    drill_note = " (including drill data)" if metrics["include_drill"] else ""
    return (
        f"Operational Brief{drill_note}: {metrics['active_warnings']} active warning(s) across "
        f"{metrics['total_zones']} response zone(s) with an average WTA score of {metrics['average_wta_score']}. "
        f"Zone alerts: {metrics['critical_zones']} critical, {metrics['gap_zones']} gap, {metrics['surge_zones']} surge. "
        f"Assistance queue has {metrics['pending_assistance_requests']} open request(s). "
        f"Triage queue has {metrics['triage_open_cases']} open case(s) out of {metrics['triage_total_cases']} total, "
        f"including {metrics['triage_life_safety_open']} active life-safety case(s) and "
        f"{metrics['triage_needs_review']} case(s) needing human review."
    )


async def generate_situation_brief(
    db: Session,
    include_drill: bool = False,
) -> Tuple[Dict[str, Any], str]:
    metrics = compute_situation_metrics(db, include_drill=include_drill)
    metrics_json = json.dumps(metrics, sort_keys=True)
    input_hash = hashlib.sha256(metrics_json.encode("utf-8")).hexdigest()

    model_used = "Deterministic Brief Engine"
    is_fallback = True
    notice: Optional[str] = None
    narrative = _deterministic_brief(metrics)

    provider_order = []
    if settings.GEMINI_API_KEY:
        provider_order.append("gemini")
    if settings.OPENAI_API_KEY:
        provider_order.append("openai")

    if not provider_order:
        notice = "No LLM API key configured; using deterministic brief template."
    else:
        prompt = (
            "You are an emergency operations briefer. Narrate ONLY the exact JSON metrics below in 2-4 concise sentences.\n"
            "CRITICAL RULE: Do NOT calculate, round differently, or invent ANY number not present in the JSON.\n"
            f"Metrics JSON: {metrics_json}"
        )
        for provider in provider_order:
            candidate_model = settings.GEMINI_MODEL if provider == "gemini" else "gpt-4o-mini"
            try:
                async with httpx.AsyncClient(timeout=settings.AI_REQUEST_TIMEOUT_SECONDS) as client:
                    if provider == "gemini":
                        url = (
                            "https://generativelanguage.googleapis.com/v1beta/"
                            f"models/{candidate_model}:generateContent?key={settings.GEMINI_API_KEY}"
                        )
                        resp = await client.post(url, json={"contents": [{"parts": [{"text": prompt}]}]})
                        if resp.status_code != 200:
                            raise RuntimeError(f"Gemini HTTP {resp.status_code}")
                        cand_text = resp.json()["candidates"][0]["content"]["parts"][0]["text"].strip()
                    else:
                        resp = await client.post(
                            "https://api.openai.com/v1/chat/completions",
                            headers={"Authorization": f"Bearer {settings.OPENAI_API_KEY}"},
                            json={
                                "model": candidate_model,
                                "messages": [{"role": "user", "content": prompt}],
                                "temperature": 0.1,
                            },
                        )
                        if resp.status_code != 200:
                            raise RuntimeError(f"OpenAI HTTP {resp.status_code}")
                        cand_text = resp.json()["choices"][0]["message"]["content"].strip()

                ok, reason = validate_brief_numbers(cand_text, metrics)
                if ok:
                    narrative = cand_text
                    model_used = candidate_model
                    is_fallback = False
                    notice = None
                    break
                else:
                    logger.warning(f"Situation brief rejected ({reason}); falling back.")
                    notice = f"AI brief rejected ({reason}); using deterministic brief."
            except Exception as exc:
                logger.warning(f"Situation brief LLM failed ({exc}); falling back.")
                notice = f"LLM unavailable ({exc}); using deterministic brief."

    result = {
        "narrative": narrative,
        "metrics": metrics,
        "model_used": model_used,
        "is_fallback": is_fallback,
        "notice": notice,
        "generated_at": datetime.now(timezone.utc).isoformat(),
        "include_drill": include_drill,
        "ai_label": "AI-generated, review required",
    }
    return result, input_hash

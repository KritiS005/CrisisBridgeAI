import json
from typing import List, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from pydantic import ValidationError
from sqlalchemy.orm import Session

from backend.app.config import settings
from backend.app.database import get_db
from backend.app.models.intake_triage import IntakeReport, TriageCase
from backend.app.models.user import User
from backend.app.schemas.triage import (
    CitizenIntakeSummaryOut,
    IntakeTextRequest,
    TriageCaseOut,
    TriageCasePatch,
)
from backend.app.services.audit_service import log_audit_event
from backend.app.services.auth_service import require_authority, require_citizen
from backend.app.services.triage_service import (
    check_intake_rate_limit,
    process_text_intake,
    serialize_triage_case,
)
from backend.app.services.websocket_manager import ws_manager

router = APIRouter(tags=["Intake & Triage"])


def _get_client_ip(request: Request) -> str:
    """Only trusts X-Forwarded-For when TRUSTED_PROXY is explicitly enabled."""
    if settings.TRUSTED_PROXY:
        xff = request.headers.get("x-forwarded-for") or request.headers.get("X-Forwarded-For")
        if xff:
            first_ip = xff.split(",")[0].strip()
            if first_ip:
                return first_ip
    return request.client.host if request.client else "unknown"


@router.post("/reports/intake", response_model=TriageCaseOut, status_code=status.HTTP_201_CREATED)
async def submit_text_intake(
    request: Request,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_citizen),
):
    """
    Citizen-only text intake endpoint (Step 3).
    Enforces max body size, per-user + per-IP rate limits, sanitization, PII redaction,
    deterministic life-safety scan, LLM/fallback extraction, geo-matching, and duplicate clustering.
    """
    raw_body = await request.body()
    if len(raw_body) > settings.INTAKE_MAX_BODY_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_CONTENT_TOO_LARGE,
            detail=f"Request body exceeds maximum allowed size of {settings.INTAKE_MAX_BODY_BYTES} bytes.",
        )

    client_ip = _get_client_ip(request)
    check_intake_rate_limit(user_id=current_user.id, client_ip=client_ip)

    try:
        body_json = json.loads(raw_body.decode("utf-8"))
        payload = IntakeTextRequest.model_validate(body_json)
    except ValidationError as ve:
        raise HTTPException(status_code=422, detail=ve.errors())
    except Exception:
        raise HTTPException(status_code=400, detail="Invalid JSON request body.")

    # Idempotency check for offline queue retries
    if payload.client_request_id:
        existing_rep = (
            db.query(IntakeReport)
            .filter(
                IntakeReport.citizen_id == current_user.id,
                IntakeReport.client_request_id == payload.client_request_id,
            )
            .first()
        )
        if existing_rep and existing_rep.triage_case:
            return serialize_triage_case(existing_rep.triage_case)

    out, _input_hash, audit_details = await process_text_intake(
        db=db,
        citizen=current_user,
        raw_text=payload.text,
        language=payload.language,
        latitude=payload.latitude,
        longitude=payload.longitude,
        is_drill=payload.is_drill,
        client_ip=client_ip,
        client_request_id=payload.client_request_id,
    )

    log_audit_event(
        db=db,
        event_type="INTAKE_TRIAGED",
        entity_type="TriageCase",
        entity_id=out.id,
        user=current_user,
        summary=(
            f"Intake #{out.intake_report_id} -> Case #{out.id} "
            f"(urgency={out.urgency}, status={out.status}, life_safety={out.life_safety_flagged}, model={out.model_used})"
        ),
        details=audit_details,
        ip_address=client_ip,
    )

    if not out.life_safety_flagged:
        try:
            await ws_manager.broadcast(
                "TRIAGE_CASE_CREATED",
                {
                    "id": out.id,
                    "urgency": out.urgency,
                    "status": out.status,
                    "response_zone_name": out.response_zone_name,
                    "life_safety_flagged": out.life_safety_flagged,
                    "is_drill": out.is_drill,
                },
                target_roles=["authority", "administrator"],
            )
        except Exception:
            pass

    return out


@router.get("/reports/mine", response_model=List[CitizenIntakeSummaryOut])
def get_my_intake_reports(
    db: Session = Depends(get_db),
    current_user: User = Depends(require_citizen),
):
    """
    Citizen-only minimal list of the caller's own intake reports.
    Excludes AI fields, authority notes, and other citizens' data.
    """
    cases = (
        db.query(TriageCase)
        .filter(TriageCase.citizen_id == current_user.id)
        .order_by(TriageCase.created_at.desc(), TriageCase.id.desc())
        .all()
    )
    return [
        CitizenIntakeSummaryOut(
            id=c.id,
            status=c.status,
            created_at=c.created_at,
            response_zone_name=c.response_zone_name,
            text=c.intake_report.raw_text if c.intake_report else "",
        )
        for c in cases
    ]


@router.get("/reports/intake/{case_id}", response_model=CitizenIntakeSummaryOut)
def get_my_intake_report_detail(
    case_id: int,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_citizen),
):
    """
    Citizen-only minimal detail for a single intake report owned by the caller.
    Returns 404 (never 403) if the case does not exist or belongs to another citizen.
    """
    case = (
        db.query(TriageCase)
        .filter(TriageCase.id == case_id, TriageCase.citizen_id == current_user.id)
        .first()
    )
    if not case:
        raise HTTPException(status_code=404, detail="Report not found.")
    return CitizenIntakeSummaryOut(
        id=case.id,
        status=case.status,
        created_at=case.created_at,
        response_zone_name=case.response_zone_name,
        text=case.intake_report.raw_text if case.intake_report else "",
    )


@router.get("/triage/cases", response_model=List[TriageCaseOut])
def list_triage_cases(
    status_filter: Optional[str] = Query(None),
    include_drill: bool = Query(False),
    db: Session = Depends(get_db),
    current_user: User = Depends(require_authority),
):
    """
    Authority/Administrator-only triage queue. Excludes drill cases by default.
    """
    query = db.query(TriageCase)
    if not include_drill:
        query = query.filter(TriageCase.is_drill == False)
    if status_filter:
        query = query.filter(TriageCase.status == status_filter)

    cases = query.order_by(TriageCase.life_safety_flagged.desc(), TriageCase.created_at.desc()).all()
    urgency_rank = {"critical": 0, "high": 1, "medium": 2, "low": 3}
    cases.sort(
        key=lambda c: (
            0 if c.life_safety_flagged else 1,
            urgency_rank.get((c.final_urgency or c.urgency or "low").lower(), 3),
            -(c.id or 0),
        )
    )
    return [serialize_triage_case(c) for c in cases]


@router.patch("/triage/cases/{case_id}", response_model=TriageCaseOut)
async def update_triage_case(
    case_id: int,
    patch: TriageCasePatch,
    db: Session = Depends(get_db),
    current_user: User = Depends(require_authority),
):
    """
    Authority/Administrator-only triage case update. Audit-logged and broadcast via WebSocket.
    """
    case = db.query(TriageCase).filter(TriageCase.id == case_id).first()
    if not case:
        raise HTTPException(status_code=404, detail="Triage case not found.")

    prior_state = {
        "status": case.status,
        "final_need_type": case.final_need_type,
        "final_urgency": case.final_urgency,
        "assigned_to": case.assigned_to,
        "authority_notes": case.authority_notes,
    }

    if patch.status is not None:
        case.status = patch.status
    if patch.final_need_type is not None:
        case.final_need_type = patch.final_need_type
    if patch.final_urgency is not None:
        case.final_urgency = patch.final_urgency
    if patch.assigned_to is not None:
        case.assigned_to = patch.assigned_to
    if patch.authority_notes is not None:
        case.authority_notes = patch.authority_notes

    case.updated_by_id = current_user.id
    db.commit()
    db.refresh(case)

    out = serialize_triage_case(case)

    log_audit_event(
        db=db,
        event_type="TRIAGE_CASE_UPDATED",
        entity_type="TriageCase",
        entity_id=case.id,
        user=current_user,
        summary=f"Triage case #{case.id} updated by {current_user.email} (status={case.status})",
        details={
            "prior_state": prior_state,
            "new_state": {
                "status": case.status,
                "final_need_type": case.final_need_type,
                "final_urgency": case.final_urgency,
                "assigned_to": case.assigned_to,
                "authority_notes": case.authority_notes,
            },
            "actor": {
                "user_id": current_user.id,
                "email": current_user.email,
                "role": current_user.role,
            },
        },
    )

    try:
        await ws_manager.broadcast(
            "TRIAGE_CASE_UPDATED",
            {
                "id": out.id,
                "urgency": out.final_urgency or out.urgency,
                "status": out.status,
                "response_zone_name": out.response_zone_name,
                "life_safety_flagged": out.life_safety_flagged,
                "is_drill": out.is_drill,
            },
            target_roles=["authority", "administrator"],
        )
        if case.citizen_id is not None:
            await ws_manager.send_personal_message(
                {
                    "type": "TRIAGE_STATUS_UPDATED",
                    "data": {"id": out.id, "status": out.status},
                },
                user_id=case.citizen_id,
            )
    except Exception:
        pass

    return out

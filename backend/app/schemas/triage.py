from datetime import datetime
from typing import List, Literal, Optional
from pydantic import BaseModel, ConfigDict, Field


NeedTypeLiteral = Literal["rescue", "medical", "shelter", "food_water", "evacuation", "hazard_report", "other"]
UrgencyLiteral = Literal["critical", "high", "medium", "low"]
TriageStatusLiteral = Literal["received", "needs_review", "triaged", "assigned", "resolved"]


class IntakeTextRequest(BaseModel):
    text: str = Field(..., min_length=3, max_length=4000)
    language: str = Field(default="en", min_length=2, max_length=16)
    latitude: Optional[float] = Field(default=None, ge=-90.0, le=90.0)
    longitude: Optional[float] = Field(default=None, ge=-180.0, le=180.0)
    is_drill: bool = False
    client_request_id: Optional[str] = Field(default=None, max_length=64)


class ExtractedTriagePayload(BaseModel):
    need_type: NeedTypeLiteral
    urgency: UrgencyLiteral
    people_affected: int = Field(default=1, ge=1, le=10000)
    hazard_visible: Optional[str] = Field(default=None, max_length=255)
    language: str = Field(..., min_length=2, max_length=16)
    summary: str = Field(..., min_length=3, max_length=500)
    confidence: float = Field(..., ge=0.0, le=1.0)


class TriageCaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    intake_report_id: int
    citizen_id: Optional[int] = None
    response_zone_id: Optional[int] = None
    response_zone_name: Optional[str] = None
    cluster_id: Optional[str] = None
    duplicate_count: int = 1

    need_type: str
    urgency: str
    people_affected: int
    hazard_visible: Optional[str] = None
    language: str
    summary: str
    confidence: float

    life_safety_flagged: bool
    life_safety_terms: List[str] = []
    status: str

    assigned_to: Optional[str] = None
    authority_notes: Optional[str] = None
    final_need_type: Optional[str] = None
    final_urgency: Optional[str] = None

    raw_text: Optional[str] = None
    sanitized_text: Optional[str] = None
    latitude: Optional[float] = None
    longitude: Optional[float] = None

    model_used: str
    is_fallback: bool
    notice: Optional[str] = None
    is_drill: bool
    ai_label: str = "AI-generated, review required"
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None


class TriageCasePatch(BaseModel):
    status: Optional[TriageStatusLiteral] = None
    final_need_type: Optional[NeedTypeLiteral] = None
    final_urgency: Optional[UrgencyLiteral] = None
    assigned_to: Optional[str] = Field(default=None, max_length=255)
    authority_notes: Optional[str] = Field(default=None, max_length=2000)


class CitizenIntakeSummaryOut(BaseModel):
    """Minimal citizen-facing status view: no AI fields, no authority notes, no other citizens' data."""
    id: int
    status: str
    created_at: Optional[datetime] = None
    response_zone_name: Optional[str] = None
    text: str

from typing import List, Optional, Literal
from pydantic import BaseModel, Field, ConfigDict


class ComprehensionTestRequest(BaseModel):
    warning_text: str = Field(..., min_length=5, max_length=5000)
    language: Literal["en", "hi"] = "en"
    zone_id: Optional[int] = None
    affected_region: Optional[str] = Field(default=None, max_length=255)
    disaster_type: Optional[str] = Field(default=None, max_length=100)
    title: Optional[str] = Field(default=None, max_length=255)


class PersonaEvaluation(BaseModel):
    id: Literal["elderly", "low_literacy", "non_hindi_speaker", "visually_impaired", "first_time_visitor"]
    label: str
    status: Literal["pass", "risk"]
    reason: str
    flagged_phrase: Optional[str] = None
    missing_element: Optional[str] = None
    suggested_fix: Optional[str] = None


class RewriteChange(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    from_text: str = Field(..., alias="from")
    to: str


class ComprehensionRewrite(BaseModel):
    text: str
    changes: List[RewriteChange] = []


class LLMComprehensionPayload(BaseModel):
    """Strict schema validated against LLM structured JSON output."""
    score: int = Field(..., ge=0, le=100)
    personas: List[PersonaEvaluation] = Field(..., min_length=5, max_length=5)
    rewrite: ComprehensionRewrite


class ComprehensionTestResponse(BaseModel):
    test_id: Optional[int] = None
    score: int = Field(..., ge=0, le=100)
    personas: List[PersonaEvaluation]
    rewrite: ComprehensionRewrite
    has_changes: bool = False
    model_used: str
    is_fallback: bool = False
    notice: Optional[str] = None
    grounding_passed: bool = True
    grounding_warnings: List[str] = []
    ai_label: str = "AI-generated, review required"

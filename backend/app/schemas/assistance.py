from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime

class AssistanceRequestCreate(BaseModel):
    warning_id: int
    response_zone_id: Optional[int] = None
    category: str # evacuation, medical, shelter, food_water, special_needs, other
    urgency_level: str = "High" # Critical, High, Medium
    headcount: int = 1
    location_description: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    contact_phone: Optional[str] = None
    special_notes: Optional[str] = None

    # Generative AI Emergency Understanding
    original_description: Optional[str] = None
    voice_transcript: Optional[str] = None
    detected_language: Optional[str] = None
    ai_summary: Optional[str] = None
    ai_extracted_data: Optional[str] = None
    ai_reviewed: Optional[bool] = False
    ai_processing_status: Optional[str] = None

class AssistanceRequestUpdate(BaseModel):
    status: Optional[str] = None # Pending, Acknowledged, Dispatched, Resolved
    dispatched_unit_notes: Optional[str] = None

class AssistanceDispatch(BaseModel):
    dispatched_unit_notes: Optional[str] = "Disaster Quick Response Unit"

class AssistanceVerifyArrival(BaseModel):
    assistance_arrived: bool # True = Arrived, False = Not yet arrived / Still waiting
    citizen_feedback_notes: Optional[str] = None

class AssistanceResolve(BaseModel):
    resolution_notes: Optional[str] = None

class AssistanceRequestOut(BaseModel):
    id: int
    warning_id: int
    response_zone_id: Optional[int] = None
    user_id: Optional[int] = None
    category: str
    urgency_level: str
    headcount: int
    location_description: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    contact_phone: Optional[str] = None
    special_notes: Optional[str] = None
    status: str
    
    # Acknowledgement
    acknowledged_by_id: Optional[int] = None
    acknowledged_at: Optional[datetime] = None
    
    # Dispatch
    dispatched_by_id: Optional[int] = None
    dispatched_at: Optional[datetime] = None
    dispatched_unit_notes: Optional[str] = None
    
    # Citizen Verification
    citizen_verification_status: Optional[str] = None
    citizen_verified_at: Optional[datetime] = None
    citizen_verification_notes: Optional[str] = None
    
    # Resolution
    resolved_by_id: Optional[int] = None
    resolved_at: Optional[datetime] = None
    resolution_notes: Optional[str] = None
    
    # Additional Context
    user_full_name: Optional[str] = None
    warning_title: Optional[str] = None
    zone_name: Optional[str] = None

    # Generative AI Emergency Understanding
    original_description: Optional[str] = None
    voice_transcript: Optional[str] = None
    detected_language: Optional[str] = None
    ai_summary: Optional[str] = None
    ai_extracted_data: Optional[str] = None
    ai_reviewed: Optional[bool] = False
    ai_processing_status: Optional[str] = None
    
    created_at: Optional[datetime] = None
    updated_at: Optional[datetime] = None

    class Config:
        from_attributes = True

class AssistanceUnderstandingRequest(BaseModel):
    text: str
    language_hint: Optional[str] = "auto" # en, hi, mixed, auto

class AssistanceUnderstandingResponse(BaseModel):
    situation_summary: str
    category: str # evacuation, medical, shelter, food_water, special_needs
    category_label: str
    category_confidence: str # high, medium, low
    headcount: Optional[int] = None
    urgency_level: str = "High" # Critical, High, Medium
    urgency_reason: Optional[str] = None
    location_description: Optional[str] = None
    contact_phone: Optional[str] = None
    special_notes: Optional[str] = None
    immediate_danger: List[str] = Field(default_factory=list)
    missing_information: List[str] = Field(default_factory=list)
    detected_language: str = "en" # en, hi, mixed
    provider: str = "Deterministic Fallback"

class AudioTranscriptionResponse(BaseModel):
    transcript: str
    detected_language: str = "en"
    provider: str = "Browser Speech / Server"
    success: bool = True
    error: Optional[str] = None

from sqlalchemy import Boolean, Column, DateTime, Float, ForeignKey, Integer, String, Text
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from backend.app.database import Base


class IntakeReport(Base):
    __tablename__ = "intake_reports"

    id = Column(Integer, primary_key=True, index=True)
    citizen_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    client_request_id = Column(String(64), nullable=True, index=True)
    raw_text = Column(Text, nullable=False)
    sanitized_text = Column(Text, nullable=False)
    language = Column(String(16), default="en", nullable=False)
    latitude = Column(Float, nullable=True)
    longitude = Column(Float, nullable=True)
    response_zone_id = Column(Integer, ForeignKey("response_zones.id", ondelete="SET NULL"), nullable=True, index=True)
    response_zone_name = Column(String(255), nullable=True)
    life_safety_flagged = Column(Boolean, default=False, nullable=False, index=True)
    life_safety_terms_json = Column(Text, nullable=True)
    embedding_json = Column(Text, nullable=True)
    is_drill = Column(Boolean, default=False, nullable=False, index=True)
    client_ip = Column(String(64), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

    triage_case = relationship("TriageCase", back_populates="intake_report", uselist=False, cascade="all, delete-orphan")


class TriageCase(Base):
    __tablename__ = "triage_cases"

    id = Column(Integer, primary_key=True, index=True)
    intake_report_id = Column(Integer, ForeignKey("intake_reports.id", ondelete="CASCADE"), nullable=False, unique=True)
    citizen_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True, index=True)
    response_zone_id = Column(Integer, ForeignKey("response_zones.id", ondelete="SET NULL"), nullable=True, index=True)
    response_zone_name = Column(String(255), nullable=True)
    cluster_id = Column(String(64), nullable=True, index=True)
    duplicate_count = Column(Integer, default=1, nullable=False)

    need_type = Column(String(64), nullable=False)
    urgency = Column(String(32), nullable=False)
    people_affected = Column(Integer, default=1, nullable=False)
    hazard_visible = Column(String(255), nullable=True)
    language = Column(String(16), default="en", nullable=False)
    summary = Column(Text, nullable=False)
    confidence = Column(Float, default=0.0, nullable=False)

    life_safety_flagged = Column(Boolean, default=False, nullable=False, index=True)
    life_safety_terms_json = Column(Text, nullable=True)
    status = Column(String(32), default="received", nullable=False, index=True)

    assigned_to = Column(String(255), nullable=True)
    authority_notes = Column(Text, nullable=True)
    final_need_type = Column(String(64), nullable=True)
    final_urgency = Column(String(32), nullable=True)

    model_used = Column(String(100), nullable=False)
    is_fallback = Column(Boolean, default=False, nullable=False)
    is_drill = Column(Boolean, default=False, nullable=False, index=True)
    ai_label = Column(String(64), default="AI-generated, review required", nullable=False)

    updated_by_id = Column(Integer, ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

    intake_report = relationship("IntakeReport", back_populates="triage_case")

from sqlalchemy import Boolean, Column, DateTime, ForeignKey, Integer, String, Text
from sqlalchemy.sql import func
from backend.app.database import Base


class ComprehensionTest(Base):
    __tablename__ = "comprehension_tests"

    id = Column(Integer, primary_key=True, index=True)
    user_id = Column(Integer, ForeignKey("users.id", ondelete="CASCADE"), nullable=False, index=True)
    zone_id = Column(Integer, ForeignKey("response_zones.id", ondelete="SET NULL"), nullable=True)
    input_hash = Column(String(64), nullable=False, index=True)
    language = Column(String(10), default="en", nullable=False)
    score = Column(Integer, nullable=False)
    personas_json = Column(Text, nullable=False)
    rewrite_text = Column(Text, nullable=False)
    model_used = Column(String(100), nullable=False)
    is_fallback = Column(Boolean, default=False, nullable=False)
    grounding_passed = Column(Boolean, default=True, nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())

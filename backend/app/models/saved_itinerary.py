"""SQLAlchemy Model for Saved Itineraries."""
import uuid
from datetime import datetime, timezone
from typing import Optional, Dict, Any
from sqlalchemy import (
    Column, String, Integer, Float, DateTime, ForeignKey, Index, JSON, Text
)
from sqlalchemy.orm import relationship

try:
    from backend.app.core.database import Base
except ImportError:
    from app.core.database import Base


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


class SavedItinerary(Base):
    """User-saved date itinerary snapshot with metadata and full JSON state."""
    __tablename__ = "saved_itineraries"

    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()), index=True)
    user_id = Column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    title = Column(String(255), nullable=False)
    trip_date = Column(String(64), nullable=True)
    start_time = Column(String(32), nullable=True)
    total_stops = Column(Integer, nullable=False, default=0)
    total_cost_min = Column(Float, nullable=True)
    total_cost_max = Column(Float, nullable=True)
    total_distance_km = Column(Float, nullable=True)
    notes = Column(Text, nullable=True)
    itinerary_data = Column(JSON, nullable=False)  # Full itinerary snapshot
    created_at = Column(DateTime(timezone=True), nullable=False, default=utc_now)
    updated_at = Column(DateTime(timezone=True), nullable=False, default=utc_now, onupdate=utc_now)

    user = relationship("User", back_populates="itineraries")

    __table_args__ = (
        Index("idx_saved_itineraries_user_created", "user_id", "created_at"),
    )

    def to_summary_dict(self) -> Dict[str, Any]:
        """Summary representation for list views."""
        return {
            "id": self.id,
            "title": self.title,
            "trip_date": self.trip_date,
            "start_time": self.start_time,
            "total_stops": self.total_stops,
            "total_cost_min": self.total_cost_min,
            "total_cost_max": self.total_cost_max,
            "total_distance_km": self.total_distance_km,
            "notes": self.notes,
            "created_at": self.created_at.isoformat() if self.created_at else None,
            "updated_at": self.updated_at.isoformat() if self.updated_at else None,
        }

    def to_detail_dict(self) -> Dict[str, Any]:
        """Detailed representation including complete JSON snapshot."""
        data = self.to_summary_dict()
        data["itinerary_data"] = self.itinerary_data
        return data

"""Models package."""
try:
    from backend.app.models.place import Place
    from backend.app.models.user import User, UserSession
    from backend.app.models.saved_itinerary import SavedItinerary
except ImportError:
    from app.models.place import Place
    from app.models.user import User, UserSession
    from app.models.saved_itinerary import SavedItinerary

__all__ = ["Place", "User", "UserSession", "SavedItinerary"]

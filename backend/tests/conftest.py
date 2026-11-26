"""Shared isolated database setup for backend tests.

The application creates its production database engine at import time.  Set the
test URL before application modules are collected so every backend test uses a
temporary SQLite database instead of the developer's local database.
"""

from __future__ import annotations

import os
import shutil
import sys
import tempfile
from pathlib import Path


_TEST_DATABASE_DIR = Path(tempfile.mkdtemp(prefix="couplelife-backend-tests-"))
_TEST_DATABASE_PATH = _TEST_DATABASE_DIR / "couplelife-test.db"

_PROJECT_ROOT = Path(__file__).resolve().parents[2]
if str(_PROJECT_ROOT) not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT))
if str(_PROJECT_ROOT / "backend") not in sys.path:
    sys.path.insert(0, str(_PROJECT_ROOT / "backend"))

# This must happen while conftest is imported, before test modules import the
# settings/database modules that construct the SQLAlchemy engine.
os.environ["DATABASE_URL"] = f"sqlite:///{_TEST_DATABASE_PATH}"


def pytest_sessionstart(session):
    """Create and seed one isolated database for the complete test session."""
    from backend.app.core.database import Base, engine
    from backend.app.models.place import Place  # noqa: F401 - registers model

    Base.metadata.create_all(bind=engine)

    from backend.app.core.database import SessionLocal

    with SessionLocal() as db:
        if db.query(Place).count() == 0:
            db.bulk_save_objects(_build_test_places())
            db.commit()


def pytest_sessionfinish(session, exitstatus):
    """Remove only the temporary database created for this test session."""
    shutil.rmtree(_TEST_DATABASE_DIR, ignore_errors=True)


def _build_test_places() -> list[Place]:
    """Return deterministic fixtures covering list, search, and itinerary APIs."""
    from backend.app.models.place import Place

    places: list[Place] = []
    categories = ("restaurant", "cafe", "dessert", "bar")
    for index in range(853):
        district = "Quận 1" if index % 3 == 0 else "Quận 3"
        category = categories[index % len(categories)]
        places.append(
            Place(
                id=f"test-place-{index:04d}",
                name=f"Test {category.title()} {index + 1}",
                category=category,
                cuisine=category,
                latitude=10.770000 + (index % 100) * 0.0001,
                longitude=106.690000 + (index % 100) * 0.0001,
                district=district,
                city="TP. Hồ Chí Minh",
                country="VN",
                formatted_address=f"{index + 1} Test Street, {district}",
                street="Test Street",
                price_min=50_000,
                price_max=200_000,
                currency="VND",
                community_stars=4.0 + (index % 10) / 10,
                review_count=100 + index,
                opening_hours="08:00 - 23:00",
                estimated_visit_minutes=90,
                suitable_for_date=True,
                tier="tier_1_ranked",
                data_status="ranking_ready",
                source_origin="backend_test_fixture",
                source_license="Test",
                couple_score=0.8,
                food_score=0.8,
                date_score=0.8,
            )
        )
    return places

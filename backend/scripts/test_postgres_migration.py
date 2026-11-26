"""Test script for PostgreSQL Migration & Fullstack DB Compatibility.
Executed inside Docker container with PostgreSQL driver.
"""
import sys
import os
from pathlib import Path

# Ensure /app is in sys.path
sys.path.insert(0, "/app")
sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

import uuid
from datetime import datetime, timezone

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

# Database URL pointing to isolated test PostgreSQL container
PG_URL = os.environ.get(
    "TEST_PG_URL",
    "postgresql+psycopg2://couplelife_user:couplelife_secure_pass_2026@couplelife-postgres-test:5432/couplelife_db"
)

def run_test():
    print(f"--- 1. Testing PostgreSQL Connection to {PG_URL.split('@')[-1]} ---")
    engine = create_engine(PG_URL, pool_pre_ping=True)
    with engine.connect() as conn:
        res = conn.execute(text("SELECT version();")).scalar()
        print(f"Connected: {res}")

    print("\n--- 2. Initializing Schema (PostgreSQL DDL) ---")
    from app.core.database import Base
    from app.models import Place, User, UserSession, SavedItinerary
    Base.metadata.create_all(bind=engine)
    print("Base.metadata.create_all() executed successfully on PostgreSQL.")

    print("\n--- 3. Running Seed Places (3,072 places) ---")
    from scripts.seed_places import seed_places
    from pathlib import Path
    seed_file = Path("/app/data/seeds/places_seed.json")
    if not seed_file.exists():
        # Fallback to local path if mounted differently
        seed_file = Path("data/seeds/places_seed.json")
    count = seed_places(db_url=PG_URL, seed_path=seed_file)
    print(f"Seeded places count: {count}")

    Session = sessionmaker(bind=engine)
    session = Session()

    print("\n--- 4. Testing User Registration & Password Hash ---")
    from app.core.security import hash_password, verify_password
    user_id = str(uuid.uuid4())
    pw_hash = hash_password("PgPassword123!")
    test_user = User(
        id=user_id,
        email="pg_test_user@example.com",
        password_hash=pw_hash,
        full_name="PostgreSQL Test User",
        avatar_url=None,
        role="user",
        status="active",
        is_active=True,
    )
    session.add(test_user)
    session.commit()
    print(f"Created user: id={test_user.id}, email={test_user.email}")
    assert verify_password("PgPassword123!", test_user.password_hash)

    print("\n--- 5. Testing User Session & Token Hash ---")
    session_id = str(uuid.uuid4())
    dummy_token_hash = "hash_" + uuid.uuid4().hex
    user_session = UserSession(
        id=session_id,
        user_id=user_id,
        token_hash=dummy_token_hash,
        device_info="PostgreSQL Docker Test Client",
        ip_address="127.0.0.1",
        expires_at=datetime.now(timezone.utc),
        is_revoked=False
    )
    session.add(user_session)
    session.commit()
    print(f"Created session: id={user_session.id}, token_hash={user_session.token_hash[:16]}...")

    print("\n--- 6. Testing Profile Update ---")
    retrieved_user = session.query(User).filter(User.id == user_id).first()
    retrieved_user.full_name = "Updated PG User Name"
    session.commit()
    session.refresh(retrieved_user)
    print(f"Updated user full_name: '{retrieved_user.full_name}'")
    assert retrieved_user.full_name == "Updated PG User Name"

    print("\n--- 7. Testing Saved Itinerary with JSON column ---")
    itin_id = str(uuid.uuid4())
    itinerary_payload = {
        "title": "Hẹn hò Quận 1 lãng mạn",
        "trip_date": "2026-12-01",
        "start_time": "18:00",
        "stops": [
            {"place_id": "p1", "name": "The Deck Saigon", "role": "dinner"},
            {"place_id": "p2", "name": "Chill Skybar", "role": "cocktail"}
        ]
    }
    saved_itin = SavedItinerary(
        id=itin_id,
        user_id=user_id,
        title=itinerary_payload["title"],
        trip_date=itinerary_payload["trip_date"],
        start_time=itinerary_payload["start_time"],
        total_stops=2,
        total_cost_min=500000.0,
        total_cost_max=1500000.0,
        total_distance_km=4.5,
        notes="Ghi chú test PostgreSQL JSON column",
        itinerary_data=itinerary_payload
    )
    session.add(saved_itin)
    session.commit()
    session.refresh(saved_itin)
    print(f"Created saved itinerary: id={saved_itin.id}, title='{saved_itin.title}', stops={len(saved_itin.itinerary_data.get('stops', []))}")
    assert saved_itin.itinerary_data["stops"][0]["name"] == "The Deck Saigon"

    print("\n--- 8. Final PostgreSQL Table Records Verification ---")
    places_total = session.query(Place).count()
    users_total = session.query(User).count()
    sessions_total = session.query(UserSession).count()
    itin_total = session.query(SavedItinerary).count()

    print(f"Total Places: {places_total} (Expected: 3072)")
    print(f"Total Users: {users_total} (Expected: 1 test user, 0 leaked local users)")
    print(f"Total Sessions: {sessions_total} (Expected: 1)")
    print(f"Total Itineraries: {itin_total} (Expected: 1)")

    assert places_total == 3072, f"Expected 3072 places, got {places_total}"
    assert users_total == 1, f"Expected 1 user, got {users_total}"
    assert sessions_total == 1, f"Expected 1 session, got {sessions_total}"
    assert itin_total == 1, f"Expected 1 itinerary, got {itin_total}"

    session.close()
    print("\n=======================================================")
    print(">>> ALL POSTGRESQL MIGRATION & COMPATIBILITY TESTS PASSED! <<<")
    print("=======================================================")

if __name__ == "__main__":
    run_test()

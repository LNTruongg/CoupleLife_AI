"""Script khởi tạo dữ liệu mẫu (Seed Data) cho bảng places từ data/seeds/places_seed.json.

Tách biệt hoàn toàn runtime database (users, sessions, saved itineraries) khỏi dữ liệu seed.
Có thể chạy độc lập khi thiết lập môi trường mới (Docker / Local / AWS).
"""
import argparse
import json
import logging
import os
import sys
from pathlib import Path

# Đảm bảo import được backend app
CURRENT_DIR = Path(__file__).resolve().parent
BACKEND_DIR = CURRENT_DIR.parent
PROJECT_ROOT = BACKEND_DIR.parent
sys.path.insert(0, str(BACKEND_DIR))

from sqlalchemy import create_engine, text
from sqlalchemy.orm import sessionmaker

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("seed_places")


def seed_places(db_url: str = None, seed_path: Path = None) -> int:
    """Nạp dữ liệu places từ file seed nếu bảng đang rỗng."""
    if not db_url:
        from app.core.config import settings
        db_url = settings.DATABASE_URL

    if not seed_path:
        candidates = [
            PROJECT_ROOT / "data" / "seeds" / "places_seed.json",
            Path("/app/data/seeds/places_seed.json"),
            Path("data/seeds/places_seed.json"),
            CURRENT_DIR.parent / "data" / "seeds" / "places_seed.json",
        ]
        for c in candidates:
            if c.exists():
                seed_path = c
                break
        if not seed_path:
            seed_path = candidates[0]

    if not seed_path.exists():
        logger.error("Không tìm thấy file seed tại: %s", seed_path)
        return 0

    logger.info("Kết nối database: %s", db_url.split("@")[-1] if "@" in db_url else db_url)
    engine = create_engine(db_url)
    Session = sessionmaker(bind=engine)
    session = Session()

    try:
        # Kiểm tra bảng places có tồn tại không
        with engine.connect() as conn:
            result = conn.execute(text("SELECT count(*) FROM places;"))
            existing_count = result.scalar()
    except Exception as e:
        logger.warning("Bảng places chưa tồn tại hoặc chưa chạy migration (%s). Khởi tạo schema...", e)
        from app.core.database import Base
        from app.models.place import Place
        Base.metadata.create_all(bind=engine)
        existing_count = 0

    if existing_count > 0:
        logger.info("Bảng places đã có sẵn %d bản ghi. Bỏ qua seed để bảo toàn dữ liệu.", existing_count)
        session.close()
        return existing_count

    logger.info("Đang đọc dữ liệu seed từ %s...", seed_path)
    with open(seed_path, "r", encoding="utf-8") as f:
        places_data = json.load(f)

    logger.info("Bắt đầu nạp %d địa điểm vào bảng places...", len(places_data))
    from app.models.place import Place

    batch_size = 500
    total_inserted = 0

    from datetime import datetime
    datetime_fields = {"created_at", "updated_at", "price_updated_at", "rating_updated_at"}

    for i in range(0, len(places_data), batch_size):
        batch = places_data[i : i + batch_size]
        place_objects = []
        for item in batch:
            cleaned_item = dict(item)
            for df in datetime_fields:
                val = cleaned_item.get(df)
                if val and isinstance(val, str):
                    try:
                        cleaned_item[df] = datetime.fromisoformat(val)
                    except Exception:
                        cleaned_item[df] = None
            place_objects.append(Place(**cleaned_item))
        session.bulk_save_objects(place_objects)
        session.commit()
        total_inserted += len(place_objects)
        logger.info("Đã nạp %d / %d địa điểm...", total_inserted, len(places_data))

    session.close()
    logger.info("Hoàn tất nạp dữ liệu! Tổng cộng: %d địa điểm.", total_inserted)
    return total_inserted


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed verified places data into database.")
    parser.add_argument("--db-url", type=str, default=None, help="SQLAlchemy database URL")
    parser.add_argument("--seed-file", type=str, default=None, help="Path to places_seed.json")
    args = parser.parse_args()

    seed_file_path = Path(args.seed_file) if args.seed_file else None
    seed_places(db_url=args.db_url, seed_path=seed_file_path)

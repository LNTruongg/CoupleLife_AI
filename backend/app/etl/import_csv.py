"""ETL Ingestion Pipeline: Imports clean restaurant datasets and sandbox data into SQLite/PostGIS DB.
Follows strict missing data policy (NULL in DB, never literal 'N/A' strings),
performs non-destructive upserts, and generates data quality reports.
"""
import os
import sys
import json
import logging
from pathlib import Path
from datetime import datetime, timezone
from typing import Dict, Any, Optional

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
sys.path.insert(0, str(ROOT_DIR))
sys.path.insert(0, str(ROOT_DIR / "backend"))

import pandas as pd
from sqlalchemy.orm import Session

try:
    from backend.app.core.config import settings
    from backend.app.core.database import SessionLocal, init_db
    from backend.app.models.place import Place
except ImportError:
    from app.core.config import settings
    from app.core.database import SessionLocal, init_db
    from app.models.place import Place

logging.basicConfig(level=logging.INFO, format="%(asctime)s [%(levelname)s] %(message)s")
logger = logging.getLogger("etl_importer")

ROOT_DIR = Path(__file__).resolve().parent.parent.parent.parent
CLEAN_RESTAURANTS_CSV = ROOT_DIR / "ai-service" / "data" / "clean" / "restaurants_clean.csv"
SCORES_CSV = ROOT_DIR / "ai-service" / "data" / "clean" / "restaurant_scores.csv"
SANDBOX_CSV = ROOT_DIR / "ai-service" / "data" / "sandbox" / "restaurants_v1_sandbox.csv"
REPORT_DIR = ROOT_DIR / "data" / "reports"


def clean_val(val: Any) -> Optional[Any]:
    """Convert pandas NaN, empty strings, and 'nan' to None (NULL)."""
    if val is None or pd.isna(val):
        return None
    if isinstance(val, str):
        s = val.strip()
        if not s or s.lower() in ("nan", "none", "null", "n/a"):
            return None
        return s
    return val


def clean_float(val: Any) -> Optional[float]:
    v = clean_val(val)
    if v is None:
        return None
    try:
        f = float(v)
        return None if (pd.isna(f) or f != f) else f
    except (ValueError, TypeError):
        return None


def clean_int(val: Any) -> Optional[int]:
    v = clean_val(val)
    if v is None:
        return None
    try:
        return int(float(v))
    except (ValueError, TypeError):
        return None


def run_etl():
    """Execute complete POI ingestion pipeline."""
    logger.info("Initializing database schema...")
    init_db()

    session: Session = SessionLocal()
    report: Dict[str, Any] = {
        "timestamp": datetime.now(timezone.utc).isoformat(),
        "phase": "Phase 1 - POI ETL Ingestion",
        "sources": [],
        "total_records_inserted": 0,
        "total_records_updated": 0,
        "total_places": 0,
        "completeness_summary": {},
    }

    try:
        # 1. Load ABSA Scores for 853 places if available
        scores_map: Dict[str, Dict[str, float]] = {}
        if SCORES_CSV.exists():
            scores_df = pd.read_csv(SCORES_CSV, encoding="utf-8-sig")
            for _, row in scores_df.iterrows():
                rid = str(row.get("restaurant_id", "")).strip()
                if rid:
                    scores_map[rid] = {
                        "food_score": clean_float(row.get("food_score")),
                        "date_score": clean_float(row.get("date_score")),
                        "couple_score": clean_float(row.get("couple_score")),
                        "romantic_score": clean_float(row.get("romantic_pct")),
                        "quietness_score": clean_float(row.get("quiet_pct")),
                        "scenery_score": clean_float(row.get("view_pct")),
                        "privacy_score": clean_float(row.get("privacy_pct")),
                        "comfort_score": clean_float(row.get("ambience_pct")),
                    }
            logger.info(f"Loaded ABSA scores for {len(scores_map)} places.")

        # 2. Ingest 853 Verified Production Restaurants
        inserted_clean = 0
        if CLEAN_RESTAURANTS_CSV.exists():
            df_clean = pd.read_csv(CLEAN_RESTAURANTS_CSV, encoding="utf-8-sig")
            for _, r in df_clean.iterrows():
                rid = str(r["restaurant_id"]).strip()
                lat = clean_float(r.get("latitude"))
                lng = clean_float(r.get("longitude"))
                rev_count = clean_int(r.get("n_reviews")) or clean_int(r.get("source_review_count")) or 0
                
                # Community stars: normalized from rating_mean / 2.0 (5-star scale)
                comm_stars = None
                r_mean = clean_float(r.get("rating_mean"))
                if r_mean is not None and 1.0 <= r_mean <= 10.0 and rev_count > 0:
                    comm_stars = round(r_mean / 2.0, 1)

                p_scores = scores_map.get(rid, {})

                cat = clean_val(r.get("place_type")) or clean_val(r.get("cuisines")) or clean_val(r.get("category_raw")) or "Ẩm thực"

                place = Place(
                    id=rid,
                    name=str(r["name"]).strip(),
                    category=cat,
                    subcategory=clean_val(r.get("cuisines")),
                    street=clean_val(r.get("address")),
                    ward=clean_val(r.get("ward")),
                    district=clean_val(r.get("district")),
                    city=clean_val(r.get("city")) or "TP. Hồ Chí Minh",
                    country="VN",
                    formatted_address=clean_val(r.get("address")),
                    latitude=lat,
                    longitude=lng,
                    price_min=clean_float(r.get("price_min")),
                    price_max=clean_float(r.get("price_max")),
                    currency="VND",
                    rating=r_mean,
                    review_count=rev_count,
                    bayes_rating=clean_float(r.get("bayes_rating")),
                    community_stars=comm_stars,
                    rating_source=clean_val(r.get("rating_source")) or "foody",
                    opening_hours=clean_val(r.get("opening_hours")),
                    opening_hours_raw=clean_val(r.get("opening_hours_raw")),
                    website=clean_val(r.get("website")),
                    source_origin=clean_val(r.get("source")) or "production_foody",
                    source_license="Proprietary",
                    source_url=clean_val(r.get("source_url")),
                    food_score=p_scores.get("food_score"),
                    date_score=p_scores.get("date_score"),
                    couple_score=p_scores.get("couple_score"),
                    romantic_score=p_scores.get("romantic_score"),
                    quietness_score=p_scores.get("quietness_score"),
                    scenery_score=p_scores.get("scenery_score"),
                    privacy_score=p_scores.get("privacy_score"),
                    comfort_score=p_scores.get("comfort_score"),
                    tier="tier_1_ranked",
                    data_status="ranking_ready",
                    suitable_for_date=True,
                )
                session.merge(place)
                inserted_clean += 1

            session.commit()
            logger.info(f"Successfully ingested {inserted_clean} verified restaurants.")
            report["sources"].append({
                "source": "restaurants_clean.csv",
                "count": inserted_clean,
                "tier": "tier_1_ranked"
            })

        # 3. Ingest Sandbox Dataset (3,072 venues, including OSM discovery)
        inserted_sandbox = 0
        updated_sandbox = 0
        if SANDBOX_CSV.exists():
            df_sandbox = pd.read_csv(SANDBOX_CSV, encoding="utf-8")
            for _, r in df_sandbox.iterrows():
                sid = str(r["sandbox_id"]).strip()
                orig_id = clean_val(r.get("original_id"))
                osm_id = clean_int(r.get("osm_id"))
                osm_type = clean_val(r.get("osm_type"))
                tier = clean_val(r.get("tier")) or "tier_2_discovery"
                data_status = clean_val(r.get("data_status")) or "discovery_ready"

                # Check if place already exists under sid or orig_id
                existing = session.query(Place).filter((Place.id == sid) | (Place.id == orig_id)).first()

                lat = clean_float(r.get("latitude"))
                lng = clean_float(r.get("longitude"))
                p_min = clean_float(r.get("price_min"))
                p_max = clean_float(r.get("price_max"))
                rev_count = clean_int(r.get("review_count")) or 0
                
                # Rating mapping
                comm_stars = None
                raw_rating = clean_float(r.get("rating"))
                if raw_rating is not None and 1.0 <= raw_rating <= 10.0 and rev_count > 0:
                    comm_stars = round(raw_rating / 2.0, 1)

                if existing:
                    # Non-destructive update: ONLY overwrite NULL fields
                    if existing.osm_id is None and osm_id is not None:
                        existing.osm_id = osm_id
                    if existing.osm_type is None and osm_type is not None:
                        existing.osm_type = osm_type
                    if existing.latitude is None and lat is not None:
                        existing.latitude = lat
                    if existing.longitude is None and lng is not None:
                        existing.longitude = lng
                    if existing.price_min is None and p_min is not None:
                        existing.price_min = p_min
                    if existing.price_max is None and p_max is not None:
                        existing.price_max = p_max
                    if existing.community_stars is None and comm_stars is not None:
                        existing.community_stars = comm_stars
                    updated_sandbox += 1
                else:
                    # New place
                    new_place = Place(
                        id=sid,
                        osm_id=osm_id,
                        osm_type=osm_type,
                        name=str(r["name"]).strip(),
                        category=clean_val(r.get("category")) or clean_val(r.get("cuisine")) or "Địa điểm",
                        cuisine=clean_val(r.get("cuisine")),
                        street=clean_val(r.get("address")),
                        ward=clean_val(r.get("ward")),
                        district=clean_val(r.get("district")),
                        city=clean_val(r.get("city")) or "TP. Hồ Chí Minh",
                        country="VN",
                        formatted_address=clean_val(r.get("address")),
                        latitude=lat,
                        longitude=lng,
                        price_min=p_min,
                        price_max=p_max,
                        currency="VND",
                        rating=raw_rating,
                        review_count=rev_count,
                        community_stars=comm_stars,
                        tier=tier,
                        data_status=data_status,
                        source_origin=clean_val(r.get("source_origin")) or "osm_sandbox",
                        source_license=clean_val(r.get("source_license")) or "OpenStreetMap (ODbL)",
                        suitable_for_date=True,
                    )
                    session.add(new_place)
                    inserted_sandbox += 1

            session.commit()
            logger.info(f"Sandbox ingestion complete: {inserted_sandbox} inserted, {updated_sandbox} non-destructively updated.")
            report["sources"].append({
                "source": "restaurants_v1_sandbox.csv",
                "inserted": inserted_sandbox,
                "updated": updated_sandbox,
            })

        # 4. Generate Data Completeness Metrics
        total = session.query(Place).count()
        with_coords = session.query(Place).filter(Place.latitude.isnot(None), Place.longitude.isnot(None)).count()
        with_price = session.query(Place).filter(Place.price_min.isnot(None)).count()
        with_rating = session.query(Place).filter(Place.community_stars.isnot(None)).count()
        with_hours = session.query(Place).filter(Place.opening_hours.isnot(None)).count()
        tier1_count = session.query(Place).filter(Place.tier == "tier_1_ranked").count()
        tier2_count = session.query(Place).filter(Place.tier != "tier_1_ranked").count()

        completeness = {
            "total_places": total,
            "coordinates_available_count": with_coords,
            "coordinates_available_pct": round(with_coords / total * 100, 2) if total else 0,
            "price_available_count": with_price,
            "price_available_pct": round(with_price / total * 100, 2) if total else 0,
            "rating_available_count": with_rating,
            "rating_available_pct": round(with_rating / total * 100, 2) if total else 0,
            "opening_hours_available_count": with_hours,
            "opening_hours_available_pct": round(with_hours / total * 100, 2) if total else 0,
            "tier_1_ranked_count": tier1_count,
            "tier_2_discovery_count": tier2_count,
        }

        report["total_places"] = total
        report["total_records_inserted"] = inserted_clean + inserted_sandbox
        report["total_records_updated"] = updated_sandbox
        report["completeness_summary"] = completeness

        REPORT_DIR.mkdir(parents=True, exist_ok=True)
        report_file = REPORT_DIR / "data_quality_report.json"
        with open(report_file, "w", encoding="utf-8") as f:
            json.dump(report, f, indent=2, ensure_ascii=False)

        logger.info(f"ETL completed successfully! Total places in DB: {total}. Quality report saved to {report_file}")
        return report

    finally:
        session.close()


if __name__ == "__main__":
    run_etl()

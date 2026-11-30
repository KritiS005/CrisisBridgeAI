"""
Dev-only, idempotent seed script for CrisisBridge AI.
Creates 3 demo Response Zones in the Patna area and 12 sample intake reports
(marked is_drill=True, including 2 near-duplicates and 1 life-safety report).

Usage:
  python backend/scripts/seed_demo.py --i-know-this-is-dev
"""

import argparse
import asyncio
import os
import sys

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..")))

from backend.app.config import settings
from backend.app.database import Base, SessionLocal, engine
from backend.app.migrations import run_safe_migrations
from backend.app.models.intake_triage import IntakeReport
from backend.app.models.response_zone import ResponseZone
from backend.app.models.user import User
from backend.app.models.warning import Warning
from backend.app.services.auth_service import get_password_hash
from backend.app.services.triage_service import process_text_intake

PATNA_ZONES = [
    {
        "name": "Patna Danapur Sector",
        "code": "PAT-DAN",
        "lat": 25.6350,
        "lng": 85.0450,
        "polygon": '{"type":"Polygon","coordinates":[[[85.02,25.61],[85.07,25.61],[85.07,25.66],[85.02,25.66],[85.02,25.61]]]}',
        "pop": 18500,
    },
    {
        "name": "Patna Kankarbagh Sector",
        "code": "PAT-KAN",
        "lat": 25.5980,
        "lng": 85.1600,
        "polygon": '{"type":"Polygon","coordinates":[[[85.13,25.57],[85.19,25.57],[85.19,25.62],[85.13,25.62],[85.13,25.57]]]}',
        "pop": 24000,
    },
    {
        "name": "Patna Gandhi Maidan Sector",
        "code": "PAT-GM",
        "lat": 25.6190,
        "lng": 85.1410,
        "polygon": '{"type":"Polygon","coordinates":[[[85.11,25.60],[85.17,25.60],[85.17,25.64],[85.11,25.64],[85.11,25.60]]]}',
        "pop": 15200,
    },
]

DEMO_REPORTS = [
    ("demo-patna-01", "Elderly family trapped on rooftop near Danapur canal, water rising fast", "en", 25.635, 85.045),
    ("demo-patna-02", "Main road flooded near Danapur market water rising", "en", 25.634, 85.044),
    ("demo-patna-03", "Main road flooded near Danapur market water rising quickly", "en", 25.636, 85.046),
    ("demo-patna-04", "Need clean drinking water and ORS packets for 12 people in Danapur", "en", 25.633, 85.042),
    ("demo-patna-05", "Transformer sparking and live electric wire fallen near Kankarbagh", "en", 25.598, 85.160),
    ("demo-patna-06", "Diabetic patient needs insulin and medical help at Kankarbagh colony", "en", 25.599, 85.162),
    ("demo-patna-07", "कंकरबाग में पीने के पानी और सूखे राशन की जरूरत है", "hi", 25.596, 85.158),
    ("demo-patna-08", "Requesting evacuation boat for 4 children near Kankarbagh bypass", "en", 25.595, 85.155),
    ("demo-patna-09", "Temporary shelter space needed near Gandhi Maidan", "en", 25.619, 85.141),
    ("demo-patna-10", "Something looks unusual near the river embankment", "en", 25.620, 85.142),
    ("demo-patna-11", "Waterlogging blocking ambulance access on Gandhi Maidan road", "en", 25.618, 85.139),
    ("demo-patna-12", "गांधी मैदान के पास आश्रय शिविर की जानकारी चाहिए", "hi", 25.621, 85.143),
]


async def seed_demo():
    settings.EMBEDDING_FORCE_DETERMINISTIC = True
    Base.metadata.create_all(bind=engine)
    run_safe_migrations()
    db = SessionLocal()
    try:
        auth = db.query(User).filter(User.email == "demo.authority@crisisbridge.local").first()
        if not auth:
            auth = User(
                email="demo.authority@crisisbridge.local",
                hashed_password=get_password_hash("DemoAuth123!"),
                full_name="Demo Officer Patna",
                role="authority",
                department="SDMA Patna",
                jurisdiction="Patna",
            )
            db.add(auth)
            db.commit()
            db.refresh(auth)

        cit = db.query(User).filter(User.email == "demo.citizen@crisisbridge.local").first()
        if not cit:
            cit = User(
                email="demo.citizen@crisisbridge.local",
                hashed_password=get_password_hash("DemoCit123!"),
                full_name="Demo Citizen Patna",
                role="citizen",
                location_name="Danapur, Patna",
                latitude=25.635,
                longitude=85.045,
                city="Patna",
                state="Bihar",
            )
            db.add(cit)
            db.commit()
            db.refresh(cit)

        warn = db.query(Warning).filter(Warning.identifier == "CB-DEMO-PATNA-001").first()
        if not warn:
            warn = Warning(
                identifier="CB-DEMO-PATNA-001",
                version=1,
                disaster_type="Flood",
                title="Patna Urban Flood Drill Warning",
                description="Simulated urban flooding across Danapur, Kankarbagh, and Gandhi Maidan.",
                severity="Severe",
                urgency="Immediate",
                certainty="Observed",
                area_name="Patna",
                recommended_instructions="Move to higher ground. Call 112 for emergencies.",
                issuing_authority_name="SDMA Patna (Demo)",
                issuing_authority_id=auth.id,
                status="Active",
                ai_approval_status="Approved",
            )
            db.add(warn)
            db.commit()
            db.refresh(warn)

        zones_created = 0
        for z in PATNA_ZONES:
            existing_z = db.query(ResponseZone).filter(ResponseZone.code == z["code"]).first()
            if not existing_z:
                db.add(ResponseZone(
                    warning_id=warn.id,
                    name=z["name"],
                    code=z["code"],
                    polygon_geojson=z["polygon"],
                    center_lat=z["lat"],
                    center_lng=z["lng"],
                    estimated_population=z["pop"],
                    risk_level="High",
                    situation_status="Attention Required",
                ))
                zones_created += 1
        db.commit()

        reports_created = 0
        for req_id, text, lang, lat, lng in DEMO_REPORTS:
            exists = db.query(IntakeReport).filter(
                IntakeReport.citizen_id == cit.id,
                IntakeReport.client_request_id == req_id,
            ).first()
            if exists:
                continue
            await process_text_intake(
                db=db,
                citizen=cit,
                raw_text=text,
                language=lang,
                latitude=lat,
                longitude=lng,
                is_drill=True,
                client_ip="127.0.0.1",
                client_request_id=req_id,
            )
            reports_created += 1

        print(f"Demo seed complete: {zones_created} zone(s) created, {reports_created} drill report(s) created.")
    finally:
        db.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Seed dev-only Patna demo zones and drill intake reports.")
    parser.add_argument("--i-know-this-is-dev", action="store_true", help="Required safety flag to run dev seeding.")
    args = parser.parse_args()
    if not args.i_know_this_is_dev:
        print("Refusing to run seed_demo.py without --i-know-this-is-dev flag.", file=sys.stderr)
        sys.exit(1)
    asyncio.run(seed_demo())

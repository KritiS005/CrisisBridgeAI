import logging
from sqlalchemy import text
from backend.app.database import engine

logger = logging.getLogger("crisisbridge.migrations")

def run_safe_migrations():
    """
    Applies non-destructive, additive migrations to existing database tables.
    Never drops tables or clears existing records.
    """
    logger.info("Running safe additive migrations...")
    
    # Columns to ensure in assistance_requests table
    columns_to_add = [
        ("acknowledged_by_id", "INTEGER REFERENCES users(id)"),
        ("acknowledged_at", "DATETIME"),
        ("dispatched_by_id", "INTEGER REFERENCES users(id)"),
        ("dispatched_at", "DATETIME"),
        ("citizen_verification_status", "VARCHAR(50)"),
        ("citizen_verified_at", "DATETIME"),
        ("citizen_verification_notes", "TEXT"),
        ("resolved_by_id", "INTEGER REFERENCES users(id)"),
        ("resolution_notes", "TEXT"),
        ("original_description", "TEXT"),
        ("voice_transcript", "TEXT"),
        ("detected_language", "VARCHAR(50)"),
        ("ai_summary", "TEXT"),
        ("ai_extracted_data", "TEXT"),
        ("ai_reviewed", "INTEGER DEFAULT 0"),
        ("ai_processing_status", "VARCHAR(50)"),
    ]
    
    with engine.connect() as conn:
        # Check users table for preferred_language
        try:
            conn.execute(text("SELECT preferred_language FROM users LIMIT 1"))
        except Exception:
            try:
                conn.rollback()
            except Exception:
                pass
            try:
                conn.execute(text("ALTER TABLE users ADD COLUMN preferred_language VARCHAR(10) DEFAULT 'en'"))
                conn.commit()
                logger.info("Safely added column 'preferred_language' to table 'users'")
            except Exception as e:
                logger.warning(f"Could not add 'preferred_language' to users: {e}")
                try:
                    conn.rollback()
                except Exception:
                    pass

        # User location and profile columns that may be missing from older databases
        user_columns_to_add = [
            ("location_updated_at", "DATETIME"),
            ("location_accuracy_radius_m", "FLOAT DEFAULT 500.0"),
            ("district", "VARCHAR(100)"),
            ("city", "VARCHAR(100)"),
            ("state", "VARCHAR(100)"),
            ("postal_code", "VARCHAR(20)"),
            ("location_geojson", "TEXT"),
        ]
        for col_name, col_type in user_columns_to_add:
            try:
                conn.execute(text(f"SELECT {col_name} FROM users LIMIT 1"))
            except Exception:
                try:
                    conn.rollback()
                except Exception:
                    pass
                try:
                    conn.execute(text(f"ALTER TABLE users ADD COLUMN {col_name} {col_type}"))
                    conn.commit()
                    logger.info(f"Safely added column '{col_name}' to table 'users'")
                except Exception as alter_err:
                    logger.warning(f"Could not add '{col_name}' to users: {alter_err}")
                    try:
                        conn.rollback()
                    except Exception:
                        pass

        for col_name, col_type in columns_to_add:
            try:
                # Check if column already exists in table
                check_query = text(f"SELECT {col_name} FROM assistance_requests LIMIT 1")
                conn.execute(check_query)
            except Exception:
                # Column does not exist, safely add it
                try:
                    conn.rollback() # reset transaction state before altering
                except Exception:
                    pass
                try:
                    alter_query = text(f"ALTER TABLE assistance_requests ADD COLUMN {col_name} {col_type}")
                    conn.execute(alter_query)
                    conn.commit()
                    logger.info(f"Safely added column '{col_name}' to table 'assistance_requests'")
                except Exception as alter_err:
                    logger.warning(f"Could not add column '{col_name}': {alter_err}")
                    try:
                        conn.rollback()
                    except Exception:
                        pass

        # Warning RAG & Comprehension columns
        warning_rag_columns = [
            ("rag_sources_json", "TEXT"),
            ("rag_grounding_score", "VARCHAR(50)"),
            ("rag_query_used", "TEXT"),
            ("rag_status", "VARCHAR(50) DEFAULT 'Grounded'"),
            ("comprehension_score_before", "INTEGER"),
            ("comprehension_score_after", "INTEGER"),
            ("ignored_persona_risks_json", "TEXT"),
        ]
        for col_name, col_type in warning_rag_columns:
            try:
                check_query = text(f"SELECT {col_name} FROM warnings LIMIT 1")
                conn.execute(check_query)
            except Exception:
                try:
                    conn.rollback()
                except Exception:
                    pass
                try:
                    alter_query = text(f"ALTER TABLE warnings ADD COLUMN {col_name} {col_type}")
                    conn.execute(alter_query)
                    conn.commit()
                    logger.info(f"Safely added column '{col_name}' to table 'warnings'")
                except Exception as alter_err:
                    logger.warning(f"Could not add column '{col_name}' to warnings: {alter_err}")
                    try:
                        conn.rollback()
                    except Exception:
                        pass
        # Ensure authority_notifications table exists
        try:
            conn.execute(text("SELECT id FROM authority_notifications LIMIT 1"))
        except Exception:
            try:
                conn.rollback()
            except Exception:
                pass
            try:
                from backend.app.models.authority_notification import AuthorityNotification
                AuthorityNotification.__table__.create(bind=conn, checkfirst=True)
                conn.commit()
                logger.info("Safely created table 'authority_notifications'")
            except Exception as table_err:
                logger.warning(f"Could not create table 'authority_notifications': {table_err}")
                try:
                    conn.rollback()
                except Exception:
                    pass
    
        # Ensure comprehension_tests table exists
        try:
            conn.execute(text("SELECT id FROM comprehension_tests LIMIT 1"))
        except Exception:
            try:
                conn.rollback()
            except Exception:
                pass
            try:
                from backend.app.models.comprehension_test import ComprehensionTest
                ComprehensionTest.__table__.create(bind=conn, checkfirst=True)
                conn.commit()
                logger.info("Safely created table 'comprehension_tests'")
            except Exception as table_err:
                logger.warning(f"Could not create table 'comprehension_tests': {table_err}")
                try:
                    conn.rollback()
                except Exception:
                    pass
    
        # Ensure intake_reports and triage_cases tables exist
        for table_label, model_import in [
            ("intake_reports", "IntakeReport"),
            ("triage_cases", "TriageCase"),
        ]:
            try:
                conn.execute(text(f"SELECT id FROM {table_label} LIMIT 1"))
            except Exception:
                try:
                    conn.rollback()
                except Exception:
                    pass
                try:
                    import backend.app.models.intake_triage as intake_mod
                    getattr(intake_mod, model_import).__table__.create(bind=conn, checkfirst=True)
                    conn.commit()
                    logger.info(f"Safely created table '{table_label}'")
                except Exception as table_err:
                    logger.warning(f"Could not create table '{table_label}': {table_err}")
                    try:
                        conn.rollback()
                    except Exception:
                        pass

        # Ensure client_request_id column exists on intake_reports
        try:
            conn.execute(text("SELECT client_request_id FROM intake_reports LIMIT 1"))
        except Exception:
            try:
                conn.rollback()
            except Exception:
                pass
            try:
                conn.execute(text("ALTER TABLE intake_reports ADD COLUMN client_request_id VARCHAR(64)"))
                conn.commit()
                logger.info("Safely added column 'client_request_id' to table 'intake_reports'")
            except Exception as col_err:
                logger.warning(f"Could not add 'client_request_id' to intake_reports: {col_err}")
                try:
                    conn.rollback()
                except Exception:
                    pass

    logger.info("Safe additive migrations complete.")


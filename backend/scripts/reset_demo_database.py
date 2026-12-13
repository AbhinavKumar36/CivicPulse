"""Reset the configured demo SQLite database and re-seed synthetic Bhubaneswar data."""

import sys
from pathlib import Path

BACKEND_ROOT = Path(__file__).resolve().parents[1]
if str(BACKEND_ROOT) not in sys.path:
    sys.path.insert(0, str(BACKEND_ROOT))

from app.core.config import get_settings
from app.database.session import Base, SessionLocal, engine, init_db
from scripts.seed_database import seed_database


def main() -> None:
    settings = get_settings()
    if not settings.database_url.startswith("sqlite"):
        raise RuntimeError("reset_demo_database.py is restricted to local SQLite demo databases.")

    import app.models.domain  # noqa: F401

    Base.metadata.drop_all(bind=engine)
    init_db(engine)
    with SessionLocal() as db:
        counts = seed_database(db)
    print(f"Demo database reset and re-seeded: {counts}")


if __name__ == "__main__":
    main()

import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, Session, sessionmaker

_default_file = Path(__file__).resolve().parent.parent / "bnb.db"
DATABASE_URL = os.environ.get("DATABASE_URL", f"sqlite:///{_default_file.as_posix()}")

# SQLite refuses by default to share a connection across FastAPI's worker threads.
_connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
engine = create_engine(DATABASE_URL, connect_args=_connect_args)
SessionLocal = sessionmaker(engine)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as session:
        yield session


def init_db() -> None:
    """Create missing tables, and add the example places to an empty database."""
    from .data import PLACES
    from .models import Place

    Base.metadata.create_all(engine)
    with SessionLocal() as db:
        if db.query(Place).first() is None:
            db.add_all(
                Place(position=i, status="live", amenities=["solar", "wifi", "hot_water", "ac"], **place)
                for i, place in enumerate(PLACES)
            )
            db.commit()

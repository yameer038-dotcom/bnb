import os
from pathlib import Path

from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

_default_file = Path(__file__).resolve().parent.parent / "bnb.db"
DATABASE_URL = os.environ.get("DATABASE_URL", f"sqlite:///{_default_file.as_posix()}")

# SQLite refuses by default to share a connection across FastAPI's worker threads.
_connect_args = {"check_same_thread": False} if DATABASE_URL.startswith("sqlite") else {}
# hide_parameters: a database error in the log must not carry what people typed (phones, treatments)
engine = create_engine(DATABASE_URL, connect_args=_connect_args, hide_parameters=True)
SessionLocal = sessionmaker(engine)


class Base(DeclarativeBase):
    pass


def get_db():
    with SessionLocal() as session:
        yield session


def add_missing_columns() -> None:
    """Add columns that models have but an existing database lacks.

    There are no migrations yet: this keeps an existing database working when a
    feature adds a column. Added columns start empty (NULL) on existing rows.
    """
    from sqlalchemy import inspect, text
    from sqlalchemy.exc import OperationalError

    with engine.begin() as connection:
        inspector = inspect(connection)  # the same connection that adds: another one may still see the old schema
        for table in Base.metadata.sorted_tables:
            if not inspector.has_table(table.name):
                continue
            existing = {column["name"] for column in inspector.get_columns(table.name)}
            for column in table.columns:
                if column.name not in existing:
                    kind = column.type.compile(dialect=engine.dialect)
                    try:
                        connection.execute(text(f'ALTER TABLE "{table.name}" ADD COLUMN "{column.name}" {kind}'))
                    except OperationalError as error:
                        if "duplicate column" not in str(error):  # it is there already: nothing to add
                            raise


def init_db() -> None:
    """Create missing tables, and add the example places to an empty database."""
    from . import features
    from .data import PLACES
    from .models import Place

    features.import_all()
    Base.metadata.create_all(engine)
    add_missing_columns()
    from .demo_backfill import fill_details
    from .settings import production
    with SessionLocal() as db:
        if db.query(Place).first() is None and not production():
            db.add_all(
                Place(position=i, status="live", amenities=["solar", "wifi", "hot_water", "ac"], **place)
                for i, place in enumerate(PLACES)
            )
            db.commit()
        fill_details(db)
        from .features.medical_trips import add_demo_exam
        add_demo_exam(db)

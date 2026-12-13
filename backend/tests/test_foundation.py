import sqlite3
import tempfile
from pathlib import Path

from sqlalchemy import create_engine, inspect

from app import db as db_module
from app.models import User
from tests.helpers import account


def test_missing_columns_are_added_to_an_old_database(monkeypatch):
    with tempfile.TemporaryDirectory() as folder:
        path = Path(folder, "old.db")
        old = sqlite3.connect(path)
        old.execute("CREATE TABLE users (id INTEGER PRIMARY KEY, email VARCHAR(254), name VARCHAR(80), role VARCHAR(8), password_hash VARCHAR(200), created_at DATETIME)")
        old.execute("INSERT INTO users (email, name, role, password_hash) VALUES ('a@b.c', 'A', 'guest', 'x')")
        old.commit()
        old.close()

        engine = create_engine(f"sqlite:///{path.as_posix()}")
        monkeypatch.setattr(db_module, "engine", engine)
        db_module.add_missing_columns()

        columns = {c["name"] for c in inspect(engine).get_columns("users")}
        assert {"phone", "phone_verified"} <= columns
        with engine.connect() as connection:
            assert connection.exec_driver_sql("SELECT email, phone FROM users").one() == ("a@b.c", None)
        engine.dispose()


def test_make_admin(client):
    from app.db import SessionLocal
    from app.make_admin import main

    account(client, "boss@example.com", role="guest")
    main("Boss@example.com")
    with SessionLocal() as db:
        assert db.query(User).filter(User.email == "boss@example.com").one().role == "admin"

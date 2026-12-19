"""Admin booking list: the `payment` filter runs after LIMIT 500, so older matches never show."""
import _be1_env as env
from datetime import date, datetime, timedelta, timezone

with env.make_client() as client:
    from helpers import account, admin, live_place
    account(client, "host@example.com")
    pid = live_place(client)
    from app.db import SessionLocal
    from app.models import BookingRecord
    with SessionLocal() as db:
        d = date.today() + timedelta(days=30)
        for i in range(520):   # 520 card bookings, then ONE older wallet booking waiting for a check
            db.add(BookingRecord(reference=f"C{i:04d}", place_id=pid, check_in=d, check_out=d + timedelta(days=1), guests=1,
                                 pay_method="card", transaction_number="", total=50, pay_now=5, status="pending",
                                 created_at=datetime.now(timezone.utc) - timedelta(minutes=i)))
        db.add(BookingRecord(reference="WALLET-OLD", place_id=pid, check_in=d, check_out=d + timedelta(days=1), guests=1,
                             pay_method="shamcash", transaction_number="123", total=50, pay_now=5, status="pending",
                             created_at=datetime.now(timezone.utc) - timedelta(days=2)))
        db.commit()
    admin(client)
    rows = client.get("/api/admin/bookings?payment=unpaid").json()
    print("unpaid rows returned:", len(rows), "(1 expected)")
    assert [r["reference"] for r in rows] == ["WALLET-OLD"], "BUG: the unpaid wallet booking is hidden"

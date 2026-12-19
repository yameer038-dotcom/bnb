from datetime import date, datetime, timezone

from app import clock


def test_syria_today_is_ahead_of_utc_after_9pm(monkeypatch):
    # 22:30 UTC on 1 June is already 02:30 on 2 June in Syria (UTC+3)
    class FakeNow(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 6, 1, 22, 30, tzinfo=timezone.utc).astimezone(tz)

    monkeypatch.setattr(clock, "datetime", FakeNow)
    assert clock.syria_today() == date(2026, 6, 2)


def test_syria_today_same_day_in_the_afternoon(monkeypatch):
    class FakeNow(datetime):
        @classmethod
        def now(cls, tz=None):
            return datetime(2026, 6, 1, 12, 0, tzinfo=timezone.utc).astimezone(tz)

    monkeypatch.setattr(clock, "datetime", FakeNow)
    assert clock.syria_today() == date(2026, 6, 1)

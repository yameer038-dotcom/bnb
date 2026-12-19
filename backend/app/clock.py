"""Today's date in Syria.

The server may run in any time zone (a cloud host is usually UTC), so
`date.today()` can be a day behind Syria for three hours every night. Syria
has used UTC+3 all year since 2022 (no daylight saving), so a fixed offset is
correct and needs no time zone database (Windows has none).
"""
from datetime import date, datetime, timedelta, timezone

SYRIA = timezone(timedelta(hours=3))


def syria_today() -> date:
    return datetime.now(SYRIA).date()

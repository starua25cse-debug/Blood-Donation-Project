from datetime import date, datetime, timedelta, timezone
from typing import Annotated

from pydantic import AfterValidator

try:
    from zoneinfo import ZoneInfo

    DHAKA_TZ = ZoneInfo("Asia/Dhaka")
except Exception:
    # Fallback for Windows environments where tzdata package may not be installed
    DHAKA_TZ = timezone(timedelta(hours=6))


def dhaka_now() -> datetime:
    return datetime.now(DHAKA_TZ)


def dhaka_today() -> date:
    return dhaka_now().date()


def ensure_utc_datetime(value: datetime) -> datetime:
    if value.tzinfo is None:
        return value.replace(tzinfo=timezone.utc)
    return value


UtcDatetime = Annotated[datetime, AfterValidator(ensure_utc_datetime)]

"""Local scheduler (the 'cron' of this project). One process, started with `python -m worker serve`."""
import logging
from datetime import date, datetime, timezone

from . import pipeline, runs

log = logging.getLogger(__name__)


def needs_catch_up(engine, now: datetime | None = None) -> bool:
    """True when no successful run has started today. Covers a computer that was off at the scheduled time."""
    now = now or datetime.now().astimezone()
    last = runs.last_ok(engine, "daily_bars")
    if not last:
        return True
    started = last["started_at"]
    if isinstance(started, str):
        started = datetime.fromisoformat(started)
    if started.tzinfo is None:
        started = started.replace(tzinfo=timezone.utc)  # runs.py stores UTC; SQLite returns it without a zone
    return started.astimezone(now.tzinfo).date() < now.date()


def serve(engine, hour: int = 3, minute: int = 30):
    """Run at hour:minute local time every day, and once at start-up if today's run is missing.
    The US market closes at 4 PM Eastern, about 2:30 AM in India in winter, so 03:30 is a safe default there."""
    from apscheduler.schedulers.blocking import BlockingScheduler
    if needs_catch_up(engine):
        log.info("No run yet today: catching up now.")
        pipeline.nightly(engine)
    scheduler = BlockingScheduler()
    scheduler.add_job(lambda: pipeline.nightly(engine), "cron", hour=hour, minute=minute, id="nightly",
                      misfire_grace_time=6 * 3600, coalesce=True, max_instances=1)
    log.info("Worker waiting; next run at %02d:%02d local time.", hour, minute)
    scheduler.start()

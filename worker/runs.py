"""Run log. The assistant reads worker_runs to say how fresh the stored data is."""
import json
from datetime import datetime, timezone
from uuid import uuid4

from sqlalchemy import select, update

from backend.app.db.schema import worker_runs


def start(engine, job: str, total: int = 0) -> str:
    run_id = str(uuid4())
    with engine.begin() as conn:
        conn.execute(worker_runs.insert().values(id=run_id, job=job, started_at=datetime.now(timezone.utc),
                                                 status="running", symbols_total=total, symbols_done=0, symbols_failed=0))
    return run_id


def finish(engine, run_id: str, *, done: int, failed: int, data_through=None, detail: dict | None = None):
    status = "ok" if failed == 0 else "partial" if done else "failed"
    with engine.begin() as conn:
        conn.execute(update(worker_runs).where(worker_runs.c.id == run_id).values(
            finished_at=datetime.now(timezone.utc), status=status, symbols_done=done, symbols_failed=failed,
            data_through=data_through, detail=json.dumps(detail or {}, default=str)[:4000]))
    return status


def last_ok(engine, job: str):
    with engine.connect() as conn:
        return conn.execute(select(worker_runs).where(worker_runs.c.job == job, worker_runs.c.status.in_(("ok", "partial")))
                            .order_by(worker_runs.c.started_at.desc()).limit(1)).mappings().first()

# Worker project

Runs beside the site and keeps stored data fresh for the Market assistant. It writes to the same database as the backend.

| Command (from the repo root) | What it does |
| --- | --- |
| `python -m worker run-once --limit 50` | Trial run on the first 50 stocks |
| `python -m worker run-once` | Full run on every active stock in the `stocks` table (first run backfills from 2022 and can take hours) |
| `python -m worker serve` | Stays running; runs every day at 03:30 local time and catches up at start if today's run is missing |
| `python -m worker status` | Shows stored data and the last 5 runs |

Setup: `pip install -r worker/requirements.txt`, with the same `backend/.env` the site uses (DB_MODE and DATABASE_URL).

Jobs today: daily price top-up (Yahoo), RSI(14) for every stock and day. Planned: nightly strategy backtests, 5-minute bars.
The assistant tool `indicator_screen` reads what this worker stores. If the worker has never run, the tool says so.

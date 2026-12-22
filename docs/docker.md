# Running with Docker

One image runs two services (see `compose.yaml`):

| Service | What it runs | Port |
|---|---|---|
| `trading-app` | FastAPI backend, which also serves the built React app; includes Node.js for the assistant's backtest tool | 127.0.0.1:8080 |
| `worker` | `python -m worker serve`: the nightly job that stores daily bars and indicators, plus a catch-up run at start if today's run is missing | none |

Nothing secret is baked into the image. Settings are read at run time from **`backend/.env`**, which compose loads with `env_file`.

## First time

```powershell
Copy-Item backend/.env.example backend/.env   # then fill in the real values
docker compose build
docker compose up -d
docker compose ps                              # both services should become "healthy"
```

Open http://localhost:8080. The health check is at http://localhost:8080/api/health.

## Everyday commands

```powershell
docker compose logs -f trading-app
docker compose logs -f worker
docker compose run --rm worker python -m worker run-once --limit 50     # a trial nightly run on 50 stocks
docker compose run --rm worker python -m worker run-once --symbols AAPL MSFT
docker compose exec worker python -m worker status                     # last runs and stored data
docker compose restart worker                                          # after changing the worker schedule
docker compose down                                                    # stop; data on the volume is kept
```

## Updating

```powershell
git pull
docker compose build
docker compose up -d        # recreates the containers with the new image
```

After you change only `backend/.env`, run `docker compose up -d` again. The containers are recreated and read the new values; no rebuild is needed.

## How the env file is used

- `env_file: ./backend/.env` loads every variable into both containers. `.env.example` and `backend/.env.example` list every variable the code reads, with placeholder values.
- `.dockerignore` keeps `.env` files, databases (`*.db`), `node_modules`, logs and the `video/` folder out of the build, so secrets never end up in an image layer.
- `compose.yaml` pins the paths that must be container paths: `FRONTEND_DIST`, `BACKTEST_LIB_DIR`, `NODE_BIN` and `LOCAL_DB_PATH`. These override any Windows paths in `backend/.env`.
- **Database:**
  - With `DB_MODE=supabase`, both services use `DATABASE_URL`.
  - With `DB_MODE=local`, both use the SQLite file `/data/trading.db` on the shared `trading-data` volume. To start from your existing local file, copy it in once:
    `docker compose cp trading.db trading-app:/data/trading.db`
- **Worker schedule:** set `WORKER_TZ` (default `Asia/Kolkata`), `WORKER_HOUR` (default 3) and `WORKER_MINUTE` (default 30) in `backend/.env`, then run `docker compose up -d`.
- **Cloud Run:** the image is unchanged (`cloudbuild.yaml`). Set the same variables on the service, using Secret Manager for the keys. Cloud Run runs only the web app; run the worker separately, for example as a Cloud Run job or a scheduled job running `python -m worker run-once`.

## Rotating the old secrets

Earlier versions of `Dockerfile` contained real values for these variables, so they are in the git history and in any image built from those versions:

- `DATABASE_URL` (including the database password)
- `JWT_SECRET_KEY`
- `FINNHUB_API_KEY`
- `ASSISTANT_API_KEY`
- `ASSISTANT_BASE_URL`

Removing them from the file does not remove them from history, so treat them as exposed:

1. **Database:** reset the Postgres password in the Supabase dashboard (Project settings → Database), then update `DATABASE_URL` in `backend/.env` and on Cloud Run.
2. **JWT:** generate a new key with `python -c "import secrets; print(secrets.token_urlsafe(48))"` and set it as `JWT_SECRET_KEY`. Everyone will need to sign in again.
3. **Finnhub:** create a new key in the Finnhub dashboard and delete the old one.
4. **Assistant:** revoke the old key in the model provider's console and create a new one.
5. Delete old images that contain the values from Artifact Registry (and locally with `docker image prune`).
6. Optional: rewrite git history (for example with `git filter-repo`) and force-push. Everyone with a clone has to re-clone, and the keys must still be rotated, because the old values may already have been copied.

## Production checklist

The template is `.env.production.example`. It has placeholders only, with required and optional settings marked.

1. **Rotate the leaked keys first.** See "Rotating the old secrets" above. Do not reuse any old value.
2. **Fill in the values:**
   - **docker compose:** `Copy-Item .env.production.example backend/.env` on the server, then replace every `<...>`.
   - **Cloud Run:**
     - Set the non-secret values as service variables.
     - Put the secrets in Secret Manager and reference them from the service: `DATABASE_URL`, `JWT_SECRET_KEY`, `FINNHUB_API_KEY` and `ASSISTANT_API_KEY`.
     - `ASSISTANT_BASE_URL` can be a plain variable unless it contains a token.
3. **Check the production-only values:**
   - `ASSISTANT_DEMO=0`
   - `CORS_ORIGINS` is your real https domain, not `*`
   - `DB_MODE=supabase` with the production `DATABASE_URL`
4. **Restart:** `docker compose up -d` (it recreates the containers with the new values), or deploy a new Cloud Run revision.
5. **Health:**
   - `curl http://localhost:8080/api/health`, or the Cloud Run URL plus `/api/health`.
   - `docker compose ps` should show both services as healthy.
6. **Run the worker once:**
   - `docker compose run --rm worker python -m worker run-once --limit 50`, then `docker compose exec worker python -m worker status`.
   - When that looks right, the scheduled nightly run takes over.
7. **Smoke test:**
   - Sign in.
   - Ask the assistant one question and check that the card shows a real source, not "Demo data".
   - Run one backtest.

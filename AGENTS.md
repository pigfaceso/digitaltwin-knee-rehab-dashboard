# AGENTS.md

FastAPI + SQLite demo for the knee-rehab digital twin. This is a **git submodule** (`digitaltwin-dashboard`); the parent repo only sees it as dirty. All app code lives in `public/`, which is also deployed as a static GitLab Page (`.gitlab-ci.yml` publishes `public/` as is; the API is not available there).

## Run

- From `public/`: `uv run uvicorn server:app --reload` → `http://127.0.0.1:8000`, health at `/health` (`uv` finds `../pyproject.toml`).
- `uv` + `uv.lock` manage the environment. Tests: `uv run python -m unittest discover -s tests` (from `dashboard/`). No lint, typecheck, or package scripts.
- `docker compose up --build` runs the app plus a Mosquitto broker. The image keeps `.venv` in `/app` and runs from `/app/public`, so the venv is never served as static files; compose bind-mounts `./public/data`.

## What it actually does

- **Live device mode:** `app.js` polls `GET /api/samples?limit=50` every 500 ms. Rows newer than page load switch the UI to live data (simulation and the Start button are disabled, the exercise follows the device, reps come from the device, each finished rep triggers `/api/analysis`). No new row for 3 s returns to simulation. Notifications (toast, event list, browser notification for important ones) and the patient status table live in `app.js` too.
- Otherwise the browser is a **simulation**: exercise definitions, angle generation, thresholds, repetition counting and the treatment stage live in `public/app.js`. Samples are stored in **localStorage** (`knee-demo-samples`), not on the server; there's no HTMX anymore.
- `server.py` only wires the lifespan (DB init + MQTT task) and serves `public/` as static files. Routes live in `public/api/`.
- **Only MQTT writes to SQLite.** `mqtt.py` subscribes to `knee/sensors`, validates the JSON in `parse_sample` (required: `timestamp_ms`, `sequence`, `exercise_key`, `thigh_angle`, `shank_angle`, `knee_angle`, `repetitions`), inserts it, and publishes the knee angle on `knee/sensors/knee_angle` for the thigh ESP32. Env: `MQTT_HOST`, `MQTT_PORT`, `MQTT_TOPIC`, `MQTT_OUT_TOPIC`. It retries every 5 s, so the server starts without a broker.
- `GET /api/analysis?exercise=<key>` scores the last completed repetition in SQLite (contiguous `repetitions` runs, so older sessions never mix in, aligned to the turning point) against an ideal flexion or extension curve, and returns `angles` and a scaled `reference` for the comparison chart. It returns 422 when there are fewer than 8 samples, which means it needs MQTT data; the browser simulation alone never feeds it.
- `/api/samples` (GET JSON newest-first, `limit` 1..1000; form-encoded POST returning an HTML fragment; DELETE clears the table) and `/fragments/storage-status` still exist; the UI only calls `GET /api/samples` (live polling).
- DB: `public/data/knee_demo.db`, created on startup with WAL. The `data/*.db` gitignore rule doesn't match this path, so the file is **tracked**; don't commit runtime changes to it casually. `report/knee_demo.db` in the parent repo is a separate snapshot. There are no migrations (`CREATE TABLE IF NOT EXISTS` only), so delete the DB after a schema change.

## Gotchas

- Keep the exercise keys (`heelSlide`, `kneeExtension`, `sitToStand`, `squat`) synchronized across `EXERCISES` in `db.py`, `REFERENCE` in `api/analysis.py`, `exercises` in `app.js`, the cards in `index.html`, and `RULES` (rep thresholds) in `hardware/thigh/thigh.ino` of the parent repo.
- Reproducible report screenshots: `/?exercise=heelSlide&snapshot=target&store=1` (`store=1` saves one sample to localStorage after 300 ms).
- Verify by starting the server, hitting `/health`, and exercising the UI. To feed SQLite, publish a sample JSON to `knee/sensors` on a local broker, then check `GET /api/samples?limit=10`. Unit tests for the analysis: `uv run python -m unittest discover -s tests` from `dashboard/`.

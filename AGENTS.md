# AGENTS.md

FastAPI + HTMX + SQLite demo for the knee-rehab digital twin. This is a **git submodule** (`digitaltwin-dashboard`); the parent repo only sees it as dirty.

## Run

- From `dashboard/`: `uv run uvicorn server:app --reload` → `http://127.0.0.1:8000`, health at `/health`.
- `uv` + `uv.lock` manage the environment. No test suite, lint, typecheck, or package scripts.
- `docker compose up --build` runs the dashboard plus an anonymous `mosquitto` broker; the dashboard container sets `MQTT_HOST=mosquitto` and bind-mounts `./data`.

## What it actually does

- It is a **simulation**: exercise definitions, angle generation, thresholds, and repetition counting live in the browser (`app.js`). `server.py` only wires the lifespan and mounts static files; routes and validation live in `api/` (`health.py`, `samples.py`, `fragments.py`).
- Two ingestion paths into SQLite:
  - HTMX `POST /api/samples` (form-encoded) — used by the in-browser simulation (`#sampleForm` in `index.html`).
  - MQTT (`mqtt.py`, started as a background task in `server.py` lifespan) — subscribes to `knee/sensors`, stores samples, publishes knee angle to `knee/sensors/knee_angle`. Env: `MQTT_HOST`, `MQTT_PORT`, `MQTT_TOPIC`, `MQTT_OUT_TOPIC` (defaults `localhost`/`1883`, `knee/sensors`, `knee/sensors/knee_angle`). The sketches in `hardware/` do not publish MQTT yet (Serial only), so this path is untested against real sensors.
  - The MQTT task retries every 5s, so the server starts fine with no broker running.
- DB is `data/knee_demo.db`, created on startup with WAL enabled, and gitignored. Do not commit it. `report/knee_demo.db` in the parent repo is a tracked snapshot, not this database.
- There are no migrations: `initialize_database()` only runs `CREATE TABLE IF NOT EXISTS` plus an index. Delete the DB after changing the schema.

## Gotchas

- Keep these three exercise lists synchronized (camelCase keys `heelSlide`, `kneeExtension`, `sitToStand`, `squat`): `EXERCISES` in `db.py`, `exercises` in `app.js`, and the cards in `index.html`.
- HTMX is loaded from a CDN in `index.html`. Without network the simulation still animates, but sample persistence (`persistSample` requires `window.htmx`) and the storage-status fragment do not update.
- `POST /api/samples` accepts form-encoded data only (415 otherwise) and returns an HTML fragment, not JSON; `calibrated` is true only for the string `true`. `GET /api/samples` returns JSON newest-first (`limit` 1..1000), and `DELETE /api/samples` clears the table.
- Reproducible report screenshots use query flags: `/?exercise=heelSlide&snapshot=target&store=1` (keys are the `EXERCISES` keys in `db.py`; `store=1` POSTs one sample after 300 ms).
- Verify by starting the server, hitting `/health`, and checking `GET /api/samples?limit=10`; there is no automated check.

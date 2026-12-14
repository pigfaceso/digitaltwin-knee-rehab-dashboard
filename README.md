# Knee Rehab Digital Twin — Dashboard

FastAPI + SQLite dashboard for the knee-rehabilitation digital twin. It shows a
knee-angle twin, counts repetitions, and scores each repetition against an ideal
curve. Data comes from two ESP32 + MPU6050 sensors (thigh and shank) over MQTT;
without a device, the browser runs a built-in simulation.

## Quick start

Requires [uv](https://docs.astral.sh/uv/) and Python 3.11+.

```sh
cd public
uv run uvicorn server:app --reload
```

Open <http://127.0.0.1:8000>. Health check: `GET /health`.

The server starts without a broker and retries MQTT every 5 s.

### Docker

```sh
docker compose up --build
```

Starts the dashboard on port 8000 and a Mosquitto broker on port 1883.
`public/data` is bind-mounted, so the database survives restarts.

## How it works

- **Simulation mode (default):** `public/app.js` generates angles, counts reps
  and tracks the treatment stage. Samples are kept in the browser's
  localStorage, not on the server.
- **Live device mode:** the page polls `GET /api/samples` every 500 ms. When new
  rows arrive, the UI follows the device (exercise, angle, reps) and requests
  `/api/analysis` after each finished rep. After 3 s without data it falls back
  to simulation.
- **Only MQTT writes to SQLite.** `public/mqtt.py` subscribes to `knee/sensors`,
  stores each valid sample, and publishes the knee angle back on
  `knee/sensors/knee_angle` for the thigh ESP32.

### MQTT payload (`knee/sensors`)

```json
{
  "timestamp_ms": 123456,
  "sequence": 42,
  "exercise_key": "heelSlide",
  "thigh_angle": 10.5,
  "shank_angle": 75.2,
  "knee_angle": 64.7,
  "repetitions": 3
}
```

Exercise keys: `heelSlide`, `kneeExtension`, `sitToStand`, `squat`.

Test without hardware:

```sh
mosquitto_pub -t knee/sensors -m '{"timestamp_ms":0,"sequence":1,"exercise_key":"heelSlide","thigh_angle":0,"shank_angle":45,"knee_angle":45,"repetitions":0}'
curl 'http://127.0.0.1:8000/api/samples?limit=10'
```

## API

| Method | Path | Description |
|--------|------|-------------|
| GET | `/health` | Health check |
| GET | `/api/samples?limit=50` | Latest samples, newest first (`limit` 1–1000) |
| POST | `/api/samples` | Insert a sample (form-encoded, returns HTML fragment) |
| DELETE | `/api/samples` | Clear all samples |
| GET | `/api/analysis?exercise=<key>` | Score the last completed rep; 422 if under 8 samples |
| GET | `/fragments/storage-status` | Storage status HTML fragment |

## Configuration

| Variable | Default |
|----------|---------|
| `MQTT_HOST` | `localhost` |
| `MQTT_PORT` | `1883` |
| `MQTT_TOPIC` | `knee/sensors` |
| `MQTT_OUT_TOPIC` | `knee/sensors/knee_angle` |

## Project layout

```
public/
  server.py     FastAPI app: lifespan (DB + MQTT) and static files
  api/          Routes: health, samples, analysis, fragments
  db.py         SQLite schema and queries (data/knee_demo.db, WAL)
  mqtt.py       MQTT subscriber and knee-angle feedback
  app.js        UI, simulation, live polling, notifications
  index.html, styles.css
tests/          Unit tests for the analysis
```

The database has no migrations; delete `public/data/knee_demo.db` after a
schema change.

## Tests

```sh
uv run python -m unittest discover -s tests
```

## Deployment

`.gitlab-ci.yml` publishes `public/` as a static GitLab Page on the default
branch. Only the browser simulation works there; the API and MQTT do not.

## License

GPL-3.0. See [LICENSE](LICENSE).

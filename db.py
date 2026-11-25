import sqlite3
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent
DATA_DIR = BASE_DIR / "data"
DATABASE_PATH = DATA_DIR / "knee_demo.db"

EXERCISES = {
    "heelSlide": "Heel Slide",
    "kneeExtension": "Knee Extension",
    "sitToStand": "Sit-to-Stand",
    "squat": "Squat",
}

_INSERT_SQL = """
    INSERT INTO exercise_samples (
        timestamp_ms, sequence, exercise_key, exercise_name,
        exercise_status, calibrated, thigh_angle, shank_angle,
        knee_angle, repetitions
    ) VALUES (
        :timestamp_ms, :sequence, :exercise_key, :exercise_name,
        :exercise_status, :calibrated, :thigh_angle, :shank_angle,
        :knee_angle, :repetitions
    )
"""


def connect() -> sqlite3.Connection:
    connection = sqlite3.connect(DATABASE_PATH, timeout=10)
    connection.row_factory = sqlite3.Row
    return connection


def initialize_database() -> None:
    DATA_DIR.mkdir(parents=True, exist_ok=True)
    with connect() as connection:
        connection.execute("PRAGMA journal_mode=WAL")
        connection.execute(
            """
            CREATE TABLE IF NOT EXISTS exercise_samples (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                timestamp_ms INTEGER NOT NULL,
                sequence INTEGER NOT NULL,
                exercise_key TEXT NOT NULL,
                exercise_name TEXT NOT NULL,
                exercise_status TEXT NOT NULL,
                calibrated INTEGER NOT NULL CHECK (calibrated IN (0, 1)),
                thigh_angle REAL NOT NULL,
                shank_angle REAL NOT NULL,
                knee_angle REAL NOT NULL,
                repetitions INTEGER NOT NULL CHECK (repetitions >= 0),
                stored_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP
            )
            """
        )
        connection.execute(
            "CREATE INDEX IF NOT EXISTS idx_samples_exercise_time "
            "ON exercise_samples(exercise_key, timestamp_ms)"
        )


def insert_sample(sample: dict) -> None:
    # exercise_name is derived from the key; callers must not supply it.
    sample = {**sample, "exercise_name": EXERCISES[sample["exercise_key"]]}
    with connect() as connection:
        connection.execute(_INSERT_SQL, sample)

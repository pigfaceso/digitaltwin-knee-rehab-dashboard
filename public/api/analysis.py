import math

from fastapi import APIRouter, HTTPException, Query
from fastapi.responses import JSONResponse

from db import EXERCISES, connect

router = APIRouter(prefix="/api", tags=["analysis"])

# Movement direction of the ideal one-rep curve; keep in sync with
# `exercises` in app.js.
REFERENCE = {
    "heelSlide": {"direction": "flexion"},
    "kneeExtension": {"direction": "extension"},
    "sitToStand": {"direction": "extension"},
    "squat": {"direction": "flexion"},
}

MIN_SAMPLES = 8


def reference_wave(direction: str, points: int) -> list[float]:
    """Ideal one-rep curve: flexion rises 0 -> 1, extension falls 1 -> 0."""
    wave = [(1 - math.cos(2 * math.pi * i / (points - 1))) / 2 for i in range(points)]
    return wave if direction == "flexion" else [1 - value for value in wave]


def similarity(angles: list[float], direction: str) -> float:
    """Shape similarity of the measured angles vs the ideal rep, 0..1.

    Pearson correlation: invariant to amplitude and offset, so only the
    movement pattern counts against the patient.
    """
    if max(angles) - min(angles) < 1e-6:
        return 0.0
    reference = reference_wave(direction, len(angles))
    mean_a = sum(angles) / len(angles)
    mean_r = sum(reference) / len(reference)
    numerator = sum((a - mean_a) * (r - mean_r) for a, r in zip(angles, reference))
    variance_a = sum((a - mean_a) ** 2 for a in angles)
    variance_r = sum((r - mean_r) ** 2 for r in reference)
    if variance_a < 1e-9 or variance_r < 1e-9:
        return 0.0
    correlation = numerator / (variance_a * variance_r) ** 0.5
    return round(min(1.0, max(0.0, correlation)), 3)


def last_rep_angles(rows) -> tuple[int, list[float]]:
    """Angles (oldest first) of the last completed repetition.

    `rows` are newest first. Samples tagged `repetitions == k` were recorded
    after rep k finished, so they hold the movement of rep k + 1. Rows are
    split into contiguous runs so an older session never mixes in. The run
    just before the current one is the last finished rep; with none yet, the
    rep in progress is used.
    """
    runs: list[tuple[int, list[float]]] = []
    for row in rows:
        if runs and runs[-1][0] == row["repetitions"]:
            runs[-1][1].append(row["knee_angle"])
        else:
            runs.append((row["repetitions"], [row["knee_angle"]]))
    tag, angles = runs[0]
    if len(runs) > 1 and runs[1][0] == tag - 1 and len(runs[1][1]) >= MIN_SAMPLES:
        tag, angles = runs[1]
    return tag + 1, angles[::-1]


def align_start(angles: list[float], direction: str) -> list[float]:
    """Drop the tail of the previous rep that opens each run.

    A rep is counted while the knee is still returning to the start position,
    so the run begins mid-return. Start it at the turning point in its first
    half: the lowest angle for flexion, the highest for extension.
    """
    half = angles[: len(angles) // 2 + 1]
    turn = min(half) if direction == "flexion" else max(half)
    return angles[half.index(turn):]


def verdict(score: float) -> str:
    if score >= 0.75:
        return "correct"
    if score >= 0.5:
        return "partially correct"
    return "incorrect"


@router.get("/analysis")
def analyze_exercise(
    exercise: str = Query(...),
    limit: int = Query(default=400, ge=8, le=1000),
) -> JSONResponse:
    if exercise not in EXERCISES:
        raise HTTPException(status_code=422, detail="Unknown exercise")
    with connect() as connection:
        rows = connection.execute(
            "SELECT knee_angle, repetitions FROM exercise_samples "
            "WHERE exercise_key = ? ORDER BY id DESC LIMIT ?",
            (exercise, limit),
        ).fetchall()
    if len(rows) < MIN_SAMPLES:
        raise HTTPException(
            status_code=422, detail="Not enough samples for this exercise"
        )

    direction = REFERENCE[exercise]["direction"]
    repetition, angles = last_rep_angles(rows)
    angles = align_start(angles, direction)
    if len(angles) < MIN_SAMPLES:
        raise HTTPException(
            status_code=422, detail="Not enough samples for the latest repetition"
        )

    score = similarity(angles, direction)
    # Ideal curve scaled to the measured range, so the chart overlays both.
    low, high = min(angles), max(angles)
    reference = [low + (high - low) * v for v in reference_wave(direction, len(angles))]
    return JSONResponse(
        {
            "exercise_key": exercise,
            "exercise_name": EXERCISES[exercise],
            "repetition": repetition,
            "samples_used": len(angles),
            "angles": angles,
            "reference": [round(v, 1) for v in reference],
            "similarity": score,
            "verdict": verdict(score),
        }
    )

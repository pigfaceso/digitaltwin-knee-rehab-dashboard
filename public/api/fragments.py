import html

from fastapi import APIRouter
from fastapi.responses import HTMLResponse

from db import EXERCISES, connect

router = APIRouter(prefix="/fragments", tags=["fragments"])


def storage_fragment(exercise_key: str | None = None) -> str:
    with connect() as connection:
        total = connection.execute("SELECT COUNT(*) FROM exercise_samples").fetchone()[0]
        if exercise_key in EXERCISES:
            exercise_count = connection.execute(
                "SELECT COUNT(*) FROM exercise_samples WHERE exercise_key = ?",
                (exercise_key,),
            ).fetchone()[0]
            last = connection.execute(
                "SELECT knee_angle, repetitions, stored_at FROM exercise_samples "
                "WHERE exercise_key = ? ORDER BY id DESC LIMIT 1",
                (exercise_key,),
            ).fetchone()
            label = EXERCISES[exercise_key]
        else:
            exercise_count = total
            last = connection.execute(
                "SELECT knee_angle, repetitions, stored_at FROM exercise_samples "
                "ORDER BY id DESC LIMIT 1"
            ).fetchone()
            label = "All exercises"

    last_angle = f"{last['knee_angle']:.1f}°" if last else "—"
    repetitions = str(last["repetitions"]) if last else "0"
    stored_at = html.escape(last["stored_at"] if last else "No samples stored")
    safe_label = html.escape(label)
    return f"""
    <div class="storage-grid">
      <div class="storage-item"><span>Total samples</span><strong>{total}</strong></div>
      <div class="storage-item"><span>{safe_label}</span><strong>{exercise_count}</strong></div>
      <div class="storage-item"><span>Last angle</span><strong>{last_angle}</strong></div>
      <div class="storage-item"><span>Stored repetitions</span><strong>{repetitions}</strong></div>
    </div>
    <p class="storage-meta">SQLite · demo/data/knee_demo.db · {stored_at}</p>
    """


@router.get("/storage-status", response_class=HTMLResponse)
def get_storage_status(exercise: str | None = None) -> HTMLResponse:
    return HTMLResponse(storage_fragment(exercise))

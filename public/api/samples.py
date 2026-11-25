from urllib.parse import parse_qs

from fastapi import APIRouter, HTTPException, Query, Request
from fastapi.responses import HTMLResponse, JSONResponse

from api.fragments import storage_fragment
from db import EXERCISES, connect, insert_sample

router = APIRouter(prefix="/api", tags=["samples"])


async def read_form(request: Request) -> dict[str, str]:
    content_type = request.headers.get("content-type", "")
    if "application/x-www-form-urlencoded" not in content_type:
        raise HTTPException(status_code=415, detail="Form-encoded data required")
    parsed = parse_qs((await request.body()).decode("utf-8"), keep_blank_values=True)
    return {key: values[-1] for key, values in parsed.items()}


def required(data: dict[str, str], key: str) -> str:
    value = data.get(key)
    if value is None or value == "":
        raise HTTPException(status_code=422, detail=f"Missing field: {key}")
    return value


def parse_integer(data: dict[str, str], key: str, minimum: int = 0) -> int:
    try:
        value = int(required(data, key))
    except ValueError as error:
        raise HTTPException(status_code=422, detail=f"Invalid integer: {key}") from error
    if value < minimum:
        raise HTTPException(status_code=422, detail=f"{key} must be at least {minimum}")
    return value


def parse_angle(data: dict[str, str], key: str) -> float:
    try:
        value = float(required(data, key))
    except ValueError as error:
        raise HTTPException(status_code=422, detail=f"Invalid angle: {key}") from error
    if not -180.0 <= value <= 360.0:
        raise HTTPException(status_code=422, detail=f"{key} is outside the accepted range")
    return value


@router.post("/samples", response_class=HTMLResponse)
async def create_sample(request: Request) -> HTMLResponse:
    data = await read_form(request)
    exercise_key = required(data, "exercise_key")
    if exercise_key not in EXERCISES:
        raise HTTPException(status_code=422, detail="Unknown exercise")

    insert_sample({
        "timestamp_ms": parse_integer(data, "timestamp_ms", 1),
        "sequence": parse_integer(data, "sequence"),
        "exercise_key": exercise_key,
        "exercise_status": required(data, "exercise_status")[:40],
        "calibrated": 1 if required(data, "calibrated").lower() == "true" else 0,
        "thigh_angle": parse_angle(data, "thigh_angle"),
        "shank_angle": parse_angle(data, "shank_angle"),
        "knee_angle": parse_angle(data, "knee_angle"),
        "repetitions": parse_integer(data, "repetitions"),
    })
    return HTMLResponse(storage_fragment(exercise_key))


@router.get("/samples")
def list_samples(
    exercise: str | None = Query(default=None),
    limit: int = Query(default=100, ge=1, le=1000),
) -> JSONResponse:
    if exercise is not None and exercise not in EXERCISES:
        raise HTTPException(status_code=422, detail="Unknown exercise")
    query = "SELECT * FROM exercise_samples"
    parameters: list[object] = []
    if exercise:
        query += " WHERE exercise_key = ?"
        parameters.append(exercise)
    query += " ORDER BY id DESC LIMIT ?"
    parameters.append(limit)
    with connect() as connection:
        rows = [dict(row) for row in connection.execute(query, parameters).fetchall()]
    return JSONResponse(rows)


@router.delete("/samples", response_class=HTMLResponse)
def clear_samples() -> HTMLResponse:
    with connect() as connection:
        connection.execute("DELETE FROM exercise_samples")
    return HTMLResponse(storage_fragment())

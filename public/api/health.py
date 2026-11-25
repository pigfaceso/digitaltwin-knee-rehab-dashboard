from fastapi import APIRouter

from db import DATABASE_PATH

router = APIRouter(tags=["health"])


@router.get("/health")
def health() -> dict[str, str]:
    return {"status": "ok", "database": str(DATABASE_PATH)}

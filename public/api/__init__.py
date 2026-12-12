from fastapi import APIRouter

from api.analysis import router as analysis_router
from api.fragments import router as fragments_router
from api.health import router as health_router
from api.samples import router as samples_router

api_router = APIRouter()
api_router.include_router(health_router)
api_router.include_router(samples_router)
api_router.include_router(fragments_router)
api_router.include_router(analysis_router)

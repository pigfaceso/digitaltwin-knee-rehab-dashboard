from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI
from fastapi.staticfiles import StaticFiles

import mqtt
from api import api_router
from db import BASE_DIR, initialize_database


@asynccontextmanager
async def lifespan(_: FastAPI):
    initialize_database()
    task = asyncio.create_task(mqtt.run())
    yield
    task.cancel()
    with suppress(asyncio.CancelledError):
        await task


app = FastAPI(title="Knee Rehabilitation Digital Twin Demo", lifespan=lifespan)
app.include_router(api_router)
app.mount("/", StaticFiles(directory=BASE_DIR, html=True), name="demo")

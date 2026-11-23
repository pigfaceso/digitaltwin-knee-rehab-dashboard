import asyncio
import json
import logging
import os

import aiomqtt

from db import EXERCISES, insert_sample

logger = logging.getLogger("mqtt")

HOST = os.environ.get("MQTT_HOST", "localhost")
PORT = int(os.environ.get("MQTT_PORT", "1883"))
TOPIC = os.environ.get("MQTT_TOPIC", "knee/sensors")
OUT_TOPIC = os.environ.get("MQTT_OUT_TOPIC", "knee/sensors/knee_angle")


def parse_sample(payload: dict) -> dict:
    exercise_key = payload.get("exercise_key")
    if exercise_key not in EXERCISES:
        raise ValueError(f"unknown exercise_key: {exercise_key!r}")

    def coerce(key, cast, minimum=None, maximum=None):
        value = payload.get(key)
        if value is None:
            raise ValueError(f"missing field: {key}")
        try:
            value = cast(value)
        except (TypeError, ValueError) as error:
            raise ValueError(f"invalid {key}: {value!r}") from error
        if minimum is not None and value < minimum:
            raise ValueError(f"{key} below minimum {minimum}")
        if maximum is not None and value > maximum:
            raise ValueError(f"{key} above maximum {maximum}")
        return value

    return {
        "timestamp_ms": coerce("timestamp_ms", int, minimum=1),
        "sequence": coerce("sequence", int, minimum=0),
        "exercise_key": exercise_key,
        "exercise_status": str(payload.get("exercise_status", "")).strip()[:40],
        "calibrated": 1 if payload.get("calibrated") else 0,
        "thigh_angle": coerce("thigh_angle", float, minimum=-180.0, maximum=360.0),
        "shank_angle": coerce("shank_angle", float, minimum=-180.0, maximum=360.0),
        "knee_angle": coerce("knee_angle", float, minimum=-180.0, maximum=360.0),
        "repetitions": coerce("repetitions", int, minimum=0),
    }


async def run() -> None:
    while True:
        try:
            async with aiomqtt.Client(HOST, PORT) as client:
                await client.subscribe(TOPIC)
                logger.info("MQTT listening on %s:%s topic %s", HOST, PORT, TOPIC)
                async for message in client.messages:
                    await _handle(client, message)
        except (aiomqtt.MqttError, OSError) as error:
            logger.warning("MQTT disconnected (%s); retrying in 5s", error)
            await asyncio.sleep(5)


async def _handle(client, message) -> None:
    try:
        sample = parse_sample(json.loads(message.payload))
    except (json.JSONDecodeError, ValueError) as error:
        logger.warning("Ignoring bad MQTT message: %s", error)
        return
    insert_sample(sample)
    await client.publish(OUT_TOPIC, json.dumps({
        "exercise_key": sample["exercise_key"],
        "knee_angle": sample["knee_angle"],
    }))
    logger.info("Stored sample for %s (knee %.1f°)", sample["exercise_key"], sample["knee_angle"])

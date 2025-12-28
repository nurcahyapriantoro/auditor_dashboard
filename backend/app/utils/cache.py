import os
from typing import Optional

try:
    import redis  # type: ignore
except Exception:  # pragma: no cover - optional dependency
    redis = None  # type: ignore


def _get_redis_client() -> Optional["redis.Redis"]:  # type: ignore[name-defined]
    url = os.getenv("REDIS_URL")
    if not url or not redis:
        return None
    try:
        return redis.Redis.from_url(url)
    except Exception:
        return None

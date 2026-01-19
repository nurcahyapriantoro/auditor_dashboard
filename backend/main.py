import logging
import os
import time
from collections import defaultdict, deque
from typing import Deque, DefaultDict, Tuple

from dotenv import find_dotenv, load_dotenv
from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from starlette.middleware.trustedhost import TrustedHostMiddleware

# Load env from nearest .env (supports placing .env at repo root).
load_dotenv(find_dotenv(), override=True)

from app.api.routes import router
from app.database import Base, engine
from app.db.setup import ensure_deadline_date_column, ensure_status_enum_values
from app.security import auth as acc_auth

logger = logging.getLogger("acc")


def _parse_csv_env(name: str, default: str) -> list[str]:
    return [v.strip() for v in os.getenv(name, default).split(",") if v.strip()]


def _docs_disabled() -> bool:
    return os.getenv("ACC_DISABLE_DOCS", "false").lower() == "true"


def _rate_limit_enabled() -> bool:
    return os.getenv("ACC_RATE_LIMIT_ENABLED", "true").lower() == "true"


def _get_client_ip(request: Request) -> str:
    xff = request.headers.get("x-forwarded-for")
    if xff:
        return xff.split(",")[0].strip()
    if request.client and request.client.host:
        return request.client.host
    return "unknown"


def create_app() -> FastAPI:
    """Single authoritative FastAPI app for production."""

    docs_disabled = _docs_disabled()
    app = FastAPI(
        title="Audit Command Center (ACC) API",
        version="0.1.0",
        docs_url=None if docs_disabled else "/docs",
        redoc_url=None if docs_disabled else "/redoc",
        openapi_url=None if docs_disabled else "/openapi.json",
    )

    allowed_hosts = _parse_csv_env("ACC_ALLOWED_HOSTS", "localhost,127.0.0.1")
    app.add_middleware(TrustedHostMiddleware, allowed_hosts=allowed_hosts)

    origins = acc_auth.frontend_origins()
    if any(o == "*" for o in origins):
        # With cookie auth (allow_credentials=True), wildcard origins are unsafe/invalid.
        raise RuntimeError("ACC_FRONTEND_ORIGINS cannot include '*' when using credentialed cookies")

    app.add_middleware(
        CORSMiddleware,
        allow_origins=origins,
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    @app.middleware("http")
    async def _security_headers(request: Request, call_next):
        response = await call_next(request)
        response.headers.setdefault("X-Content-Type-Options", "nosniff")
        response.headers.setdefault("X-Frame-Options", "DENY")
        response.headers.setdefault("Referrer-Policy", "no-referrer")
        response.headers.setdefault("Permissions-Policy", "geolocation=(), microphone=(), camera=()")
        return response

    # Basic in-memory rate limit for login/upload.
    # NOTE: Process-local; for multi-worker deployments use a shared store (e.g., Redis).
    login_limit = int(os.getenv("ACC_RATE_LOGIN_PER_MIN", "10"))
    upload_limit = int(os.getenv("ACC_RATE_UPLOAD_PER_MIN", "5"))
    window_seconds = 60
    hits: DefaultDict[Tuple[str, str], Deque[float]] = defaultdict(deque)

    @app.middleware("http")
    async def _rate_limit(request: Request, call_next):
        if not _rate_limit_enabled():
            return await call_next(request)

        if request.method.upper() == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        if path in ("/api/v1/auth/login", "/api/v1/upload"):
            ip = _get_client_ip(request)
            key = (ip, path)
            now = time.time()
            q = hits[key]
            while q and (now - q[0]) > window_seconds:
                q.popleft()
            limit = login_limit if path.endswith("/login") else upload_limit
            if len(q) >= limit:
                return JSONResponse(status_code=429, content={"detail": "Too many requests"})
            q.append(now)

        return await call_next(request)

    @app.middleware("http")
    async def _auth_guard(request: Request, call_next):
        if not acc_auth.auth_enabled():
            return await call_next(request)

        if request.method.upper() == "OPTIONS":
            return await call_next(request)

        path = request.url.path
        if path.startswith("/api/v1/") and not path.startswith("/api/v1/auth/"):
            if not acc_auth.auth_is_configured():
                return JSONResponse(
                    status_code=500,
                    content={
                        "detail": "Server authentication is not configured. Set ACC_JWT_SECRET and admin credentials env vars."
                    },
                )

            token = request.cookies.get(acc_auth.cookie_name())
            try:
                acc_auth.validate_cookie_token(token)
            except Exception as exc:
                status = getattr(exc, "status_code", 401)
                detail = getattr(exc, "detail", "Not authenticated")
                return JSONResponse(status_code=int(status), content={"detail": detail})

        return await call_next(request)

    app.include_router(router)
    return app


# Ensure tables and compatibility tweaks exist before the app serves requests.
Base.metadata.create_all(bind=engine)
ensure_deadline_date_column()
ensure_status_enum_values()

app = create_app()

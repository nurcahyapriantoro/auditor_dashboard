import os
import secrets
from datetime import datetime, timedelta
from typing import Any, Optional

from fastapi import HTTPException

try:
    from jose import JWTError, jwt  # type: ignore
except Exception:  # pragma: no cover
    JWTError = Exception  # type: ignore
    jwt = None  # type: ignore

try:
    from passlib.context import CryptContext  # type: ignore
except Exception:  # pragma: no cover
    CryptContext = None  # type: ignore


def auth_enabled() -> bool:
    return os.getenv("ACC_AUTH_ENABLED", "false").lower() == "true"


def frontend_origins() -> list[str]:
    return [
        origin.strip()
        for origin in os.getenv("ACC_FRONTEND_ORIGINS", "http://localhost:3000").split(",")
        if origin.strip()
    ]


def cookie_name() -> str:
    return os.getenv("ACC_AUTH_COOKIE_NAME", "acc_admin_token")


def cookie_secure() -> bool:
    return os.getenv("ACC_COOKIE_SECURE", "false").lower() == "true"


def cookie_samesite() -> str:
    return os.getenv("ACC_COOKIE_SAMESITE", "lax").lower()


def token_ttl_minutes() -> int:
    return int(os.getenv("ACC_TOKEN_TTL_MINUTES", "720"))


def _jwt_secret() -> str:
    return os.getenv("ACC_JWT_SECRET", "")


def _jwt_algorithm() -> str:
    return os.getenv("ACC_JWT_ALGORITHM", "HS256")


def _admin_username() -> str:
    return os.getenv("ACC_ADMIN_USERNAME") or os.getenv("USERNAME") or "admin"


def _admin_password_hash() -> Optional[str]:
    return os.getenv("ACC_ADMIN_PASSWORD_HASH")


def _admin_password_plain() -> Optional[str]:
    return os.getenv("ACC_ADMIN_PASSWORD") or os.getenv("PASSWORD")


_pwd_context = CryptContext(schemes=["bcrypt"], deprecated="auto") if CryptContext else None


def auth_is_configured() -> bool:
    if not auth_enabled():
        return False
    if jwt is None:
        return False
    if not _jwt_secret():
        return False
    if not (_admin_password_hash() or _admin_password_plain()):
        return False
    if _admin_password_hash() and _pwd_context is None:
        return False
    return True


def verify_admin_credentials(username: str, password: str) -> bool:
    if username != _admin_username():
        return False

    password_hash = _admin_password_hash()
    if password_hash:
        try:
            if _pwd_context is None:
                return False
            return _pwd_context.verify(password, password_hash)
        except Exception:
            return False

    password_plain = _admin_password_plain()
    if password_plain:
        return secrets.compare_digest(password, password_plain)

    return False


def create_access_token(subject: str) -> str:
    secret = _jwt_secret()
    if not secret:
        raise HTTPException(status_code=500, detail="ACC_JWT_SECRET is not configured")
    if jwt is None:
        raise HTTPException(status_code=500, detail="Auth dependencies are not installed (python-jose)")

    now = datetime.utcnow()
    exp = now + timedelta(minutes=token_ttl_minutes())
    payload: dict[str, Any] = {"sub": subject, "iat": int(now.timestamp()), "exp": int(exp.timestamp())}
    return jwt.encode(payload, secret, algorithm=_jwt_algorithm())


def decode_access_token(token: str) -> dict[str, Any]:
    secret = _jwt_secret()
    if not secret:
        raise HTTPException(status_code=500, detail="ACC_JWT_SECRET is not configured")
    if jwt is None:
        raise HTTPException(status_code=500, detail="Auth dependencies are not installed (python-jose)")

    return jwt.decode(token, secret, algorithms=[_jwt_algorithm()])


def validate_cookie_token(token: Optional[str]) -> None:
    if not token:
        raise HTTPException(status_code=401, detail="Not authenticated")
    try:
        decode_access_token(token)
    except JWTError:
        raise HTTPException(status_code=401, detail="Invalid or expired token")

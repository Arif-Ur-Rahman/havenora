"""Passwords, admin sessions and the links guests use to manage a booking."""

import hashlib
import hmac
import secrets
from datetime import datetime, timedelta

import jwt
from argon2 import PasswordHasher
from argon2.exceptions import Argon2Error, InvalidHashError

from .config import get_settings
from .models import AdminUser, Booking

_hasher = PasswordHasher()

# No 0/O or 1/I/L, so a reference read over the phone is not misheard.
REFERENCE_ALPHABET = "23456789ABCDEFGHJKMNPQRSTUVWXYZ"
SESSION_COOKIE = "havenora_admin"


def hash_password(password: str) -> str:
    return _hasher.hash(password)


def verify_password(password_hash: str, password: str) -> bool:
    try:
        return _hasher.verify(password_hash, password)
    except (Argon2Error, InvalidHashError):
        return False


# Checked when the email is unknown, so a wrong email takes as long to refuse
# as a wrong password.
_DUMMY_HASH = _hasher.hash(secrets.token_urlsafe(16))


def verify_dummy_password(password: str) -> None:
    verify_password(_DUMMY_HASH, password)


def _secret() -> bytes:
    return get_settings().secret_key.get_secret_value().encode()


def _password_fingerprint(admin: AdminUser) -> str:
    """Changes when the password does, which signs out every older session."""
    return hashlib.sha256(admin.password_hash.encode()).hexdigest()[:16]


def create_session_token(admin: AdminUser, now: datetime) -> str:
    payload = {
        "sub": str(admin.id),
        "pwd": _password_fingerprint(admin),
        "iat": now,
        "exp": now + timedelta(hours=get_settings().session_hours),
    }
    return jwt.encode(payload, _secret(), algorithm="HS256")


def read_session_token(token: str) -> tuple[int, str] | None:
    """The admin id and password fingerprint in a session, if it is valid."""
    try:
        payload = jwt.decode(token, _secret(), algorithms=["HS256"])
        return int(payload["sub"]), str(payload["pwd"])
    except (jwt.PyJWTError, KeyError, ValueError):
        return None


def session_matches(admin: AdminUser, fingerprint: str) -> bool:
    return admin.is_active and hmac.compare_digest(
        _password_fingerprint(admin).encode(), fingerprint.encode()
    )


def new_reference(prefix: str = "HVN") -> str:
    return f"{prefix}-" + "".join(secrets.choice(REFERENCE_ALPHABET) for _ in range(6))


def new_salt() -> str:
    return secrets.token_hex(16)


def booking_token(booking: Booking) -> str:
    """The secret in a guest's manage-booking link.

    Derived from the server's key rather than stored, so it can be put in any
    later email, and a copy of the database alone does not reveal it.
    """
    message = f"booking:{booking.reference}:{booking.token_salt}".encode()
    return hmac.new(_secret(), message, hashlib.sha256).hexdigest()[:40]


def verify_booking_token(booking: Booking, token: str) -> bool:
    return hmac.compare_digest(booking_token(booking).encode(), token.encode())

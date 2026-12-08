from typing import Any


class ApiError(Exception):
    """An error the caller can act on. Sent as
    {"error": {"code": ..., "message": ..., ...extra}}."""

    def __init__(self, status_code: int, code: str, message: str, **extra: Any):
        super().__init__(message)
        self.status_code = status_code
        self.code = code
        self.message = message
        self.extra = extra


def not_found(what: str = "Not found") -> ApiError:
    return ApiError(404, "not_found", what)

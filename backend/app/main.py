"""The Havenora booking API.

Run it for development with:  uvicorn app.main:app --reload
"""

import asyncio
import logging
from contextlib import asynccontextmanager, suppress

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse

from .config import get_settings
from .errors import ApiError
from .routers import admin, payments, public
from .services import scheduler

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")

# What a guest sees for a field that fails validation.
FIELD_MESSAGES = {
    "first_name": "Please enter your first name.",
    "last_name": "Please enter your last name.",
    "email": "Please enter a valid email address.",
    "phone": "Please enter a valid phone number, with the country code if outside Australia.",
    "message": "Please shorten your message to 1,000 characters.",
    "agree_to_terms": "Please accept the house rules and cancellation terms.",
    "guests": "Please choose the number of guests.",
    "check_in": "Please choose a check-in date.",
    "check_out": "Please choose a check-out date.",
}


@asynccontextmanager
async def lifespan(app: FastAPI):
    task = None
    if get_settings().scheduler_enabled:
        task = asyncio.create_task(scheduler.run_forever())
    yield
    if task is not None:
        task.cancel()
        with suppress(asyncio.CancelledError):
            await task


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Havenora booking API",
        version="0.1.0",
        lifespan=lifespan,
        docs_url="/api/docs" if settings.show_docs else None,
        redoc_url=None,
        openapi_url="/api/openapi.json" if settings.show_docs else None,
    )

    @app.exception_handler(ApiError)
    async def api_error(request: Request, error: ApiError):
        return JSONResponse(
            status_code=error.status_code,
            content={"error": {"code": error.code, "message": error.message, **error.extra}},
            headers={"Cache-Control": "no-store"},
        )

    @app.exception_handler(RequestValidationError)
    async def validation_error(request: Request, error: RequestValidationError):
        fields: dict[str, str] = {}
        for problem in error.errors():
            location = [part for part in problem["loc"] if part not in ("body", "query")]
            name = str(location[-1]) if location else "request"
            message = str(problem["msg"]).removeprefix("Value error, ")
            fields.setdefault(name, FIELD_MESSAGES.get(name, message))
        return JSONResponse(
            status_code=422,
            content={
                "error": {
                    "code": "invalid_request",
                    "message": next(iter(fields.values()), "Please check the details."),
                    "fields": fields,
                }
            },
        )

    app.include_router(public.router)
    app.include_router(payments.router)
    app.include_router(admin.auth_router)
    app.include_router(admin.router)
    if settings.payment_provider == "mock":
        app.include_router(payments.mock_router)
    return app


app = create_app()

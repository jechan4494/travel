from datetime import date
from typing import Annotated, Literal
from uuid import UUID
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import Depends, FastAPI, Query, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, model_validator

from . import places
from .commands import validate_action
from .gateway import Database, Failure

app = FastAPI(title="TripQuest", version="0.2.0")
bearer = HTTPBearer(auto_error=False)


@app.exception_handler(Failure)
async def failure(_: Request, exc: Failure):
    return JSONResponse({"error": exc.status}, status_code=exc.status)


@app.exception_handler(RequestValidationError)
async def invalid(_: Request, exc: RequestValidationError):
    return JSONResponse({"error": "invalid_input"}, status_code=422)


@app.middleware("http")
async def no_store(request: Request, call_next):
    response = await call_next(request)
    response.headers["Cache-Control"] = "no-store"
    return response


def authenticated(credentials: Annotated[HTTPAuthorizationCredentials | None, Depends(bearer)]):
    if not credentials:
        raise Failure(401)
    return Database(credentials.credentials)


DB = Annotated[Database, Depends(authenticated)]
Revision = Annotated[int, Query(ge=1, le=9223372036854775807)]
Name = Annotated[str, Field(min_length=1, max_length=80)]


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


class Trip(Input):
    name: Name
    country: Name
    city: Name
    start_date: date
    end_date: date
    timezone: Name

    @model_validator(mode="after")
    def validate_dates(self):
        if self.start_date.year < 1000 or self.start_date > self.end_date:
            raise ValueError("invalid dates")
        try:
            ZoneInfo(self.timezone)
        except ZoneInfoNotFoundError:
            raise ValueError("invalid timezone") from None
        return self


class PlaceId(Input):
    id: str = Field(pattern=r"^[A-Za-z0-9_-]{1,512}$")


class Detail(PlaceId):
    session: UUID | None = None


class Autocomplete(Input):
    input: str = Field(min_length=2, max_length=100)
    session: UUID


class TextSearch(Input):
    text: str = Field(min_length=2, max_length=161)


class Center(Input):
    latitude: float = Field(strict=True, ge=-90, le=90)
    longitude: float = Field(strict=True, ge=-180, le=180)


class Nearby(Input):
    center: Center
    category: Literal["restaurant", "store", "tourist_attraction"]


@app.get("/health")
def health():
    return {"status": "ok"}


@app.get("/v1/trips")
def list_trips(db: DB):
    return db.trips()


@app.post("/v1/trips", status_code=201)
def create_trip(body: Trip, db: DB):
    return db.create(body.model_dump(mode="json"))


@app.put("/v1/trips/{trip}")
def update_trip(trip: UUID, revision: Revision, body: Trip, db: DB):
    return db.change(trip, revision, body.model_dump(mode="json"))


@app.delete("/v1/trips/{trip}")
def delete_trip(trip: UUID, revision: Revision, db: DB):
    return db.change(trip, revision)


@app.get("/v1/trips/{trip}/places")
def list_saved(trip: UUID, db: DB):
    return db.saved(trip)


@app.post("/v1/trips/{trip}/places", status_code=204)
def save_place(trip: UUID, body: PlaceId, db: DB):
    db.save(trip, body.id)


@app.delete("/v1/trips/{trip}/places/{saved_id}", status_code=204)
def delete_saved(trip: UUID, saved_id: UUID, db: DB):
    db.remove(trip, saved_id)


@app.post("/v1/places/search")
def search(body: TextSearch | Detail | Nearby | Autocomplete, db: DB):
    return places.search(db, body.model_dump(mode="json", exclude_none=True))


class PhotoRequest(Input):
    name: str = Field(max_length=4096, pattern=r"^places/[a-zA-Z0-9_-]+/photos/[a-zA-Z0-9_-]+$")


@app.post("/v1/places/photo")
def photo(body: PhotoRequest, db: DB):
    return places.photo(db, body.name)


class Invitation(Input):
    code: str = Field(pattern=r"^[a-fA-F0-9]{20}$")


class Command(Input):
    request_id: UUID
    operation: Literal[
        "invite", "remove_member", "nickname", "options", "place", "visit",
        "quest_create", "quest_edit", "quest_delete", "quest_status", "schedule",
        "reorder", "item_done", "item_delete", "note", "note_delete", "photo",
        "expense", "expense_delete",
    ]
    payload: dict[str, Any] = Field(max_length=16)

    @model_validator(mode="after")
    def check_payload(self):
        validate_action(self.operation, self.payload)
        return self


@app.post("/v1/join")
def join(body: Invitation, db: DB):
    return db.call("POST", "rpc/redeem_invite", body={"code": body.code})


@app.get("/v1/trips/{trip}/snapshot")
def snapshot(trip: UUID, db: DB):
    return db.call("POST", "rpc/trip_snapshot", body={"target": str(trip)})


@app.post("/v1/trips/{trip}/actions")
def action(trip: UUID, body: Command, db: DB):
    return db.call("POST", "rpc/trip_action", body={
        **body.model_dump(mode="json"), "target": str(trip),
    })

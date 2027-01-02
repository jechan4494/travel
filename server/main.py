from datetime import date
import os
from typing import Annotated, Literal
from uuid import UUID
from typing import Any
from zoneinfo import ZoneInfo, ZoneInfoNotFoundError

from fastapi import BackgroundTasks, Depends, FastAPI, Query, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel, ConfigDict, Field, StrictBool, model_validator

from . import intro, places, push, social, traveler
from .commands import validate_action
from .gateway import Database, Failure

app = FastAPI(title="TripQuest", version="0.3.0")
production = os.getenv("APP_ENV", "development").lower() == "production"
cors_origins = [origin.strip() for origin in os.getenv("CORS_ALLOWED_ORIGINS", "").split(",") if origin.strip()]
if production and any(not origin.startswith("https://") for origin in cors_origins):
    raise RuntimeError("CORS_ALLOWED_ORIGINS must contain HTTPS origins in production")
app.add_middleware(
    CORSMiddleware,
    allow_origins=cors_origins,
    allow_origin_regex=None if production else
        r"https?://(localhost|127\.0\.0\.1|10(?:\.\d{1,3}){3}|192\.168(?:\.\d{1,3}){2}|172\.(?:1[6-9]|2\d|3[01])(?:\.\d{1,3}){2})(:\d+)?",
    allow_credentials=True,
    allow_methods=["GET", "POST", "PUT", "DELETE", "OPTIONS"],
    allow_headers=["Authorization", "Content-Type"],
)
bearer = HTTPBearer(auto_error=False)


@app.exception_handler(Failure)
async def failure(_: Request, exc: Failure):
    messages = {
        "user_daily_limit": "오늘 장소 검색 한도에 도달했어요. 내일 다시 시도해 주세요.",
        "global_daily_limit": "오늘 서비스 전체 장소 검색 한도에 도달했어요. 내일 다시 시도해 주세요.",
        "global_monthly_limit": "서비스의 월간 장소 검색 한도에 도달했어요.",
        "sku_monthly_limit": "이 Google Places 기능의 월간 사용 한도에 도달했어요.",
        "provider_rate_limit": "Google 장소 검색이 잠시 제한됐어요. 잠시 후 다시 시도해 주세요.",
        "quota_configuration": "장소 검색 한도 설정을 확인할 수 없어요. 운영자에게 문의해 주세요.",
    }
    code = exc.code or "request_failed"
    by_status = {
        401: "로그인이 만료됐어요. 다시 로그인해 주세요.",
        403: "이 정보를 볼 권한이 없어요. 여행에서 나갔거나 초대가 끝났을 수 있어요.",
        404: "찾을 수 없어요. 삭제됐거나 더 이상 참여하지 않는 여행일 수 있어요.",
        409: "다른 변경이 먼저 저장됐어요. 새로고침한 뒤 다시 시도해 주세요.",
        422: "입력한 내용을 확인해 주세요.",
        429: "요청이 너무 많아요. 잠시 후 다시 시도해 주세요.",
    }
    fallback = by_status.get(exc.status, "요청을 처리하지 못했어요. 연결 상태를 확인하고 다시 시도해 주세요.")
    message = messages.get(code, fallback)
    return JSONResponse({"error": code, "message": message}, status_code=exc.status)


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
    relation: Literal["couple", "friends", "family", "solo", "other"] | None = None
    description: str | None = Field(default=None, max_length=500)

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
    fields: Literal["details", "reviews"] = "details"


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
    return db.create(body.model_dump(mode="json", exclude_unset=True))


@app.put("/v1/trips/{trip}")
def update_trip(trip: UUID, revision: Revision, body: Trip, db: DB):
    return db.change(trip, revision, body.model_dump(mode="json", exclude_unset=True))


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


@app.get("/v1/places/usage")
def places_usage(db: DB):
    return places.usage(db)


class Invitation(Input):
    code: str = Field(pattern=r"^[a-fA-F0-9]{20}$")


class Command(Input):
    request_id: UUID
    operation: Literal[
        "invite", "remove_member", "nickname", "options", "place", "visit",
        "quest_create", "quest_edit", "quest_delete", "quest_status", "schedule",
        "reorder", "item_done", "item_delete", "note", "note_delete", "photo",
        "expense", "expense_delete", "avatar", "spot", "spot_delete", "record",
        "record_edit", "record_delete", "comment", "quest_reorder", "place_plan", "vote",
        "place_comment", "place_comment_delete", "item_edit", "quest_done", "cover_clear",
        "stop", "mine",
    ]
    payload: dict[str, Any] = Field(max_length=32)

    @model_validator(mode="after")
    def check_payload(self):
        validate_action(self.operation, self.payload)
        return self


class Introduction(Input):
    ref: str = Field(pattern=r"^[NWR][1-9]\d{0,14}$")
    lang: Literal["ko", "en", "ja", "zh-Hans", "zh-Hant", "es", "fr", "de", "th", "vi"]


@app.post("/v1/places/intro")
def place_introduction(body: Introduction, db: DB):
    """A few sentences about a public map object. "off" when no AI key is set: the app then translates for free."""
    return intro.introduce(db, body.ref, body.lang)


@app.post("/v1/join")
def join(body: Invitation, db: DB, tasks: BackgroundTasks):
    """Files a join request; the trip's owner approves it."""
    tasks.add_task(push.flush)
    return db.call("POST", "rpc/redeem_invite", body={"code": body.code})


@app.get("/v1/join")
def my_requests(db: DB):
    return db.call("POST", "rpc/my_join_requests", body={})


@app.get("/v1/trips/{trip}/requests")
def requests(trip: UUID, db: DB):
    return db.call("POST", "rpc/join_requests", body={"target": str(trip)})


class Answer(Input):
    accept: StrictBool


@app.post("/v1/trips/{trip}/requests/{user}")
def answer(trip: UUID, user: UUID, body: Answer, db: DB, tasks: BackgroundTasks):
    tasks.add_task(push.flush)
    return db.call("POST", "rpc/answer_join", body={"target": str(trip), "requester": str(user), "accept": body.accept})


class Location(Input):
    lat: float = Field(ge=-90, le=90)
    lng: float = Field(ge=-180, le=180)
    accuracy: float | None = Field(default=None, ge=0, le=100000)


@app.get("/v1/trips/{trip}/locations")
def locations(trip: UUID, db: DB):
    """The other members' last shared locations (kept only while each one shares)."""
    return db.call("POST", "rpc/member_locations", body={"target": str(trip)})


@app.put("/v1/trips/{trip}/location")
def share_location(trip: UUID, body: Location, db: DB):
    db.call("POST", "rpc/share_location", body={"target": str(trip), "lat": body.lat, "lng": body.lng,
                                                 "accuracy": body.accuracy})
    return {"ok": True}


@app.delete("/v1/trips/{trip}/location")
def clear_location(trip: UUID, db: DB):
    db.call("POST", "rpc/clear_location", body={"target": str(trip)})
    return {"ok": True}


@app.get("/v1/trips/{trip}/snapshot")
def snapshot(trip: UUID, db: DB):
    return db.call("POST", "rpc/trip_snapshot", body={"target": str(trip)})


@app.post("/v1/trips/{trip}/actions")
def action(trip: UUID, body: Command, db: DB, tasks: BackgroundTasks):
    result = db.call("POST", "rpc/trip_action", body={
        **body.model_dump(mode="json"), "target": str(trip),
    })
    # Places, schedule changes and quests notify the other members; push them to phones.
    if body.operation in NOTIFYING:
        tasks.add_task(push.flush)
    return result


class Draft(Input):
    """A quest one member suggests to another. The reward is the server's, never the proposer's."""
    name: str = Field(min_length=1, max_length=80)
    category: Literal["visit", "food", "photo", "shop", "experience", "free"] = "free"
    proof: Literal["auto", "gps", "photo", "record"] = "auto"
    saved_id: UUID | None = None
    day: date | None = None
    description: str = Field(default="", max_length=2000)


class Proposal(Input):
    to: UUID
    draft: Draft


@app.get("/v1/trips/{trip}/proposals")
def proposals(trip: UUID, db: DB):
    return db.call("POST", "rpc/trip_proposals", body={"target": str(trip)})


@app.post("/v1/trips/{trip}/proposals")
def propose(trip: UUID, body: Proposal, db: DB, tasks: BackgroundTasks):
    tasks.add_task(push.flush)
    return db.call("POST", "rpc/propose_quest", body={
        "target": str(trip), "recipient": str(body.to), "draft": body.draft.model_dump(mode="json", exclude_none=True)})


@app.post("/v1/proposals/{proposal}")
def answer_proposal(proposal: UUID, body: Answer, db: DB, tasks: BackgroundTasks):
    """Yes makes a together quest for both people; no leaves nothing behind."""
    tasks.add_task(push.flush)
    return db.call("POST", "rpc/answer_quest_proposal", body={"proposal": str(proposal), "accept": body.accept})


@app.delete("/v1/proposals/{proposal}")
def cancel_proposal(proposal: UUID, db: DB):
    return db.call("POST", "rpc/cancel_quest_proposal", body={"proposal": str(proposal)})


class PlaceAsk(Input):
    """"여기 어때?": a saved place, a word about it and maybe a day."""
    saved_id: UUID
    note: str = Field(default="", max_length=200)
    day: date | None = None


@app.get("/v1/trips/{trip}/asks")
def place_asks(trip: UUID, db: DB):
    return db.call("POST", "rpc/trip_place_asks", body={"target": str(trip)})


@app.post("/v1/trips/{trip}/asks")
def ask_place(trip: UUID, body: PlaceAsk, db: DB, tasks: BackgroundTasks):
    tasks.add_task(push.flush)
    return db.call("POST", "rpc/ask_place", body={"target": str(trip), "place": str(body.saved_id), "note": body.note,
                                                  "day": body.day.isoformat() if body.day else None})


@app.post("/v1/asks/{ask}")
def answer_ask(ask: UUID, body: Answer, db: DB, tasks: BackgroundTasks):
    """The first yes makes the place a stop of the trip."""
    tasks.add_task(push.flush)
    return db.call("POST", "rpc/answer_place_ask", body={"ask": str(ask), "yes": body.accept})


@app.delete("/v1/asks/{ask}")
def cancel_ask(ask: UUID, db: DB):
    return db.call("POST", "rpc/cancel_place_ask", body={"ask": str(ask)})


def clock():
    return Field(default=None, pattern=r"^([01]\d|2[0-3]):[0-5]\d$")


class Stay(Input):
    """The trip's 묵을곳: dates and times, booking number and memo. Members of the trip only."""
    saved_id: UUID
    check_in: date | None = None
    check_out: date | None = None
    check_in_time: str | None = clock()
    check_out_time: str | None = clock()
    booking: str | None = Field(default=None, max_length=300)
    memo: str | None = Field(default=None, max_length=1000)
    revision: int | None = Field(default=None, ge=1)

    @model_validator(mode="after")
    def check_dates(self):
        if self.check_in and self.check_out and self.check_out <= self.check_in:
            raise ValueError("check-out must be after check-in")
        return self


@app.get("/v1/trips/{trip}/stays")
def stays(trip: UUID, db: DB):
    return db.call("POST", "rpc/trip_stays", body={"target": str(trip)})


@app.put("/v1/trips/{trip}/stays")
def save_stay(trip: UUID, body: Stay, db: DB, tasks: BackgroundTasks):
    tasks.add_task(push.flush)
    return db.call("POST", "rpc/stay_save", body={"target": str(trip), "changes": body.model_dump(mode="json", exclude_none=True)})


@app.delete("/v1/trips/{trip}/stays/{stay}")
def delete_stay(trip: UUID, stay: UUID, db: DB):
    return db.call("POST", "rpc/stay_delete", body={"target": str(trip), "stay": str(stay)})


class ItemPlan(Input):
    """A stop of the itinerary: its time is booked, or it moves to another day."""
    request_id: UUID
    revision: int = Field(ge=1)
    fixed: StrictBool | None = None
    day: date | None = None


@app.put("/v1/trips/{trip}/items/{item}")
def plan_item(trip: UUID, item: UUID, body: ItemPlan, db: DB, tasks: BackgroundTasks):
    tasks.add_task(push.flush)
    return db.call("POST", "rpc/item_plan", body={"target": str(trip), "item": str(item),
                                                   "changes": body.model_dump(mode="json", exclude_none=True)})


@app.get("/v1/trips/{trip}/days/{day}")
def day_summary(trip: UUID, day: date, db: DB):
    """My day on the trip (trip time zone): arrivals, quests, XP, photos and spending."""
    return db.call("POST", "rpc/day_summary", body={"target": str(trip), "day": day.isoformat()})


NOTIFYING = {"spot", "place_plan", "schedule", "reorder", "item_edit", "item_delete", "quest_create",
             "quest_status", "quest_done"}
app.include_router(social.router(authenticated))
app.include_router(traveler.router(authenticated))

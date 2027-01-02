"""Accounts, characters, friends, trip invitations, notifications and location settings (202612240001).

Every route calls one security definer function with the caller's own JWT, so the database decides who may do
what; this layer only validates shapes and, after writes, asks the push sender to deliver new notifications.
"""
from typing import Annotated, Any, Literal
from uuid import UUID

from fastapi import APIRouter, BackgroundTasks, Depends, Query
from pydantic import BaseModel, ConfigDict, Field, StrictBool, field_validator

from . import push
from .gateway import Database, Failure

Relation = Literal["lover", "friend", "family", "other"]
Style = Literal["couple", "friends", "family", "solo", "other"]
SLOTS = ("base", "hair", "hairColor", "skin", "face", "top", "topColor", "bottom", "bottomColor",
         "shoes", "hat", "accessory", "bag")
NOTIFICATION_KINDS = ("friend_request", "friend_accepted", "trip_invite", "trip_joined", "join_request",
                      "place_added", "schedule_changed", "quest_created", "quest_completed", "trip_started", "trip_ended",
                      "quest_proposed", "quest_answered", "place_asked", "place_answered", "place_comment")


class Input(BaseModel):
    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True, allow_inf_nan=False)


class Look(Input):
    """Item ids are checked against public.character_items by the database; here only their shape."""
    base: Literal["chibi", "boy", "girl", "travel"]
    hair: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    hairColor: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    skin: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    face: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    top: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    topColor: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    bottom: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    bottomColor: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    shoes: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    hat: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    accessory: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    bag: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    kind: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    fur: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    characterId: str | None = Field(default=None, pattern=r"^[a-z][a-z0-9-]{0,23}$")
    appearanceGender: Literal["male", "female"] | None = None
    accent: str | None = Field(default=None, pattern=r"^#[0-9A-Fa-f]{6}$")


class Profile(Input):
    nickname: str | None = Field(default=None, min_length=1, max_length=20)
    gender: Literal["male", "female", "none"] | None = None
    travel_style: Style | None = None
    photo_path: str | None = Field(default=None, max_length=200, pattern=r"^[0-9a-f-]{36}/[0-9a-f-]{36}\.jpg$")
    look: Look | None = None
    onboarded: StrictBool | None = None


class FriendCode(Input):
    code: str = Field(pattern=r"^[A-Za-z]{2,6}-[2-9A-Za-z]{4}$")


class FriendRequest(Input):
    user_id: UUID
    relation: Relation = "friend"


class FriendAnswer(Input):
    accept: StrictBool
    relation: Relation | None = None


class Label(Input):
    relation: Relation


class Invite(Input):
    users: list[UUID] = Field(min_length=1, max_length=20)


class Answer(Input):
    accept: StrictBool


class CodeOptions(Input):
    hours: int = Field(default=72, ge=1, le=720)
    max_uses: int = Field(default=10, ge=1, le=50)
    approval: StrictBool = True


class TripCode(Input):
    code: str = Field(pattern=r"^[A-Za-z]{2,6}-[2-9A-Za-z]{6}$")


class Status(Input):
    status: Literal["PLANNING", "ACTIVE", "COMPLETED", "CANCELLED"]


class LocationSettings(Input):
    consent: StrictBool | None = None
    hide_minutes: int | None = Field(default=None, ge=0, le=1440)
    background: StrictBool | None = None
    record_route: StrictBool | None = None


class Read(Input):
    ids: list[UUID] | None = Field(default=None, max_length=200)


class NotificationSettings(Input):
    muted: list[Literal[NOTIFICATION_KINDS]] = Field(default_factory=list, max_length=len(NOTIFICATION_KINDS))  # type: ignore[valid-type]
    push: StrictBool = True


class PushToken(Input):
    token: str = Field(min_length=10, max_length=300, pattern=r"^[A-Za-z0-9_\-\[\]:.]+$")
    platform: Literal["ios", "android", "web"] = "ios"

    @field_validator("token")
    @classmethod
    def expo_token(cls, value: str):
        if not (value.startswith("ExponentPushToken[") or value.startswith("ExpoPushToken[")):
            raise ValueError("not an Expo push token")
        return value


def router(authenticated) -> APIRouter:
    DB = Annotated[Database, Depends(authenticated)]
    api = APIRouter(prefix="/v1")

    def rpc(db: Database, name: str, **body: Any):
        return db.call("POST", "rpc/" + name, body=body)

    def deliver(tasks: BackgroundTasks):
        tasks.add_task(push.flush)

    # ---------------------------------------------------------------- me
    @api.get("/me")
    def me(db: DB):
        return rpc(db, "my_profile")

    @api.put("/me")
    def save_me(body: Profile, db: DB):
        changes = body.model_dump(mode="json", exclude_unset=True)
        if "look" in changes and changes["look"] is not None:
            changes["look"] = {k: v for k, v in changes["look"].items() if v is not None}
        if not changes:
            raise Failure(422)
        return rpc(db, "save_profile", changes=changes)

    @api.post("/me/code")
    def new_code(db: DB):
        return {"code": rpc(db, "rotate_friend_code")}

    # ---------------------------------------------------------------- friends
    @api.post("/friends/find")
    def find(body: FriendCode, db: DB):
        return rpc(db, "find_friend", code=body.code.upper())

    @api.get("/friends")
    def friends(db: DB):
        return rpc(db, "my_friends")

    @api.get("/friends/requests")
    def friend_requests(db: DB):
        return rpc(db, "my_friend_requests")

    @api.post("/friends/requests")
    def ask(body: FriendRequest, db: DB, tasks: BackgroundTasks):
        result = rpc(db, "request_friend", target=str(body.user_id), relation=body.relation)
        deliver(tasks)
        return result

    @api.post("/friends/requests/{request}")
    def answer_request(request: UUID, body: FriendAnswer, db: DB, tasks: BackgroundTasks):
        result = rpc(db, "answer_friend", request=str(request), accept=body.accept, relation=body.relation)
        deliver(tasks)
        return result

    @api.delete("/friends/requests/{request}", status_code=204)
    def cancel_request(request: UUID, db: DB):
        rpc(db, "cancel_friend", request=str(request))

    @api.put("/friends/{user}", status_code=204)
    def label(user: UUID, body: Label, db: DB):
        rpc(db, "label_friend", target=str(user), relation=body.relation)

    @api.delete("/friends/{user}", status_code=204)
    def unfriend(user: UUID, db: DB):
        rpc(db, "unfriend", target=str(user))

    @api.post("/blocks/{user}", status_code=204)
    def block(user: UUID, db: DB):
        rpc(db, "block_user", target=str(user))

    @api.delete("/blocks/{user}", status_code=204)
    def unblock(user: UUID, db: DB):
        rpc(db, "unblock_user", target=str(user))

    # ---------------------------------------------------------------- trip invitations and codes
    @api.post("/trips/{trip}/invitations")
    def invite(trip: UUID, body: Invite, db: DB, tasks: BackgroundTasks):
        count = rpc(db, "invite_friends", target=str(trip), people=[str(u) for u in body.users])
        deliver(tasks)
        return {"invited": count}

    @api.get("/invitations")
    def invitations(db: DB):
        return rpc(db, "my_invitations")

    @api.get("/invitations/{invitation}")
    def invitation(invitation: UUID, db: DB):
        return rpc(db, "invitation", target=str(invitation))

    @api.post("/invitations/{invitation}")
    def answer_invitation(invitation: UUID, body: Answer, db: DB, tasks: BackgroundTasks):
        result = rpc(db, "answer_invitation", target=str(invitation), accept=body.accept)
        deliver(tasks)
        return result

    @api.delete("/invitations/{invitation}", status_code=204)
    def cancel_invitation(invitation: UUID, db: DB):
        rpc(db, "cancel_invitation", target=str(invitation))

    @api.post("/trips/{trip}/code")
    def make_code(trip: UUID, body: CodeOptions, db: DB):
        return rpc(db, "make_trip_code", target=str(trip), hours=body.hours, max_uses=body.max_uses,
                   approval=body.approval)

    @api.get("/trips/{trip}/code")
    def code_status(trip: UUID, db: DB):
        return rpc(db, "trip_code_status", target=str(trip))

    @api.delete("/trips/{trip}/code", status_code=204)
    def disable_code(trip: UUID, db: DB):
        rpc(db, "disable_trip_code", target=str(trip))

    @api.post("/codes/preview")
    def preview(body: TripCode, db: DB):
        return rpc(db, "preview_trip_code", code=body.code.upper())

    @api.post("/codes/join")
    def join_code(body: TripCode, db: DB, tasks: BackgroundTasks):
        result = rpc(db, "join_trip_code", code=body.code.upper())
        deliver(tasks)
        return result

    @api.put("/trips/{trip}/status")
    def status(trip: UUID, body: Status, db: DB, tasks: BackgroundTasks):
        result = rpc(db, "set_trip_status", target=str(trip), next=body.status)
        deliver(tasks)
        return result

    @api.delete("/trips/{trip}/membership", status_code=204)
    def leave(trip: UUID, db: DB):
        rpc(db, "leave_trip", target=str(trip))

    # ---------------------------------------------------------------- location
    @api.put("/trips/{trip}/location-settings")
    def location_settings(trip: UUID, body: LocationSettings, db: DB):
        changes = body.model_dump(exclude_none=True)
        if not changes:
            raise Failure(422)
        return rpc(db, "location_prefs", target=str(trip), changes=changes)

    @api.get("/trips/{trip}/route")
    def route(trip: UUID, db: DB):
        return rpc(db, "my_route", target=str(trip))

    # ---------------------------------------------------------------- notifications
    @api.get("/notifications")
    def notifications(db: DB, before: Annotated[str | None, Query(max_length=40,
                      pattern=r"^\d{4}-\d{2}-\d{2}T[0-9:.]+(Z|[+-]\d{2}:\d{2})$")] = None):
        return rpc(db, "my_notifications", before=before)

    @api.post("/notifications/read")
    def read(body: Read, db: DB):
        return {"read": rpc(db, "read_notifications", ids=None if body.ids is None else [str(i) for i in body.ids])}

    @api.delete("/notifications/{notification}", status_code=204)
    def delete_notification(notification: UUID, db: DB):
        rpc(db, "delete_notification", target=str(notification))

    @api.put("/notifications/settings")
    def notification_settings(body: NotificationSettings, db: DB):
        return rpc(db, "notification_prefs", muted_kinds=list(dict.fromkeys(body.muted)), push_on=body.push)

    @api.post("/push-tokens", status_code=204)
    def register(body: PushToken, db: DB):
        rpc(db, "register_push_token", token=body.token, platform=body.platform)

    @api.delete("/push-tokens", status_code=204)
    def unregister(body: PushToken, db: DB):
        rpc(db, "drop_push_token", token=body.token)

    return api

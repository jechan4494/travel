"""A traveller's own level, home town and expeditions (202701020001), and what they collect (202701020005).

As in social.py, every route calls one security definer function with the caller's own JWT. Nothing here takes an
amount of XP or a distance: the database works both out from what is recorded.
"""
from datetime import date
from typing import Annotated, Literal
from uuid import UUID

from fastapi import APIRouter, Depends, Query
from pydantic import BaseModel, ConfigDict, Field

from .gateway import Database


class Home(BaseModel):
    model_config = ConfigDict(extra="forbid")
    city: int = Field(ge=1, le=2147483647, strict=True)


class Seen(BaseModel):
    model_config = ConfigDict(extra="forbid")
    entry: int = Field(ge=1, le=9223372036854775807, strict=True)


class Choice(BaseModel):
    model_config = ConfigDict(extra="forbid")
    template: str = Field(pattern=r"^[a-z][a-z0-9-]{1,59}$")


class Finish(BaseModel):
    """`anyway`: end it although too little was recorded for the remaining rewards."""
    model_config = ConfigDict(extra="forbid")
    anyway: bool = Field(default=False, strict=True)


class Wear(BaseModel):
    """What to wear in one slot; null takes it off."""
    model_config = ConfigDict(extra="forbid")
    item: str | None = Field(pattern=r"^[a-z][a-z0-9-]{1,39}$")


Slot = Literal["title", "background", "icon", "frame", "passport", "map", "stamp", "emblem", "effect"]
Text = Annotated[str, Query(min_length=1, max_length=80)]


def router(authenticated):
    api = APIRouter(prefix="/v1")
    DB = Annotated[Database, Depends(authenticated)]

    def rpc(db, name, **body):
        return db.call("POST", "rpc/" + name, body=body)

    @api.get("/me/traveler")
    def traveler(db: DB):
        return rpc(db, "traveler")

    @api.put("/me/traveler/seen", status_code=204)
    def seen(body: Seen, db: DB):
        rpc(db, "traveler_saw", p_entry=body.entry)

    @api.get("/me/collection")
    def collection(db: DB):
        return rpc(db, "collection")

    @api.put("/me/collection/seen", status_code=204)
    def collection_seen(db: DB):
        rpc(db, "collection_saw")

    @api.put("/me/collection/style/{slot}")
    def wear(slot: Slot, body: Wear, db: DB):
        return rpc(db, "collection_wear", p_slot=slot, p_item=body.item)

    @api.get("/me/couple")
    def couple(db: DB):
        """Have I met 찬 and 찌스? Worked out from arrivals (202701070001)."""
        return rpc(db, "my_couple")

    @api.put("/me/couple/seen", status_code=204)
    def couple_seen(db: DB):
        rpc(db, "couple_saw")

    @api.get("/me/couple/day")
    def couple_day(on: date, db: DB):
        """What the two celebrate where I am today, or null (202701080001)."""
        return rpc(db, "couple_day", p_day=on.isoformat())

    @api.put("/me/couple/day/seen", status_code=204)
    def couple_day_seen(on: date, db: DB):
        rpc(db, "couple_day_saw", p_day=on.isoformat())

    @api.put("/me/home")
    def set_home(body: Home, db: DB):
        return rpc(db, "set_home", p_city=body.city)

    @api.get("/cities")
    def cities(q: Annotated[str, Query(min_length=1, max_length=60)], db: DB):
        return rpc(db, "find_cities", q=q)

    @api.get("/expeditions/preview")
    def preview(country: Text, city: Text, start: date, end: date, db: DB,
                relation: Literal["couple", "friends", "family", "solo", "other"] | None = None):
        return rpc(db, "expedition_preview", p_country=country, p_city=city, p_start=start.isoformat(),
                   p_end=end.isoformat(), p_relation=relation)

    @api.get("/trips/{trip}/expedition")
    def expedition(trip: UUID, db: DB):
        return rpc(db, "my_expedition", target=str(trip))

    @api.post("/trips/{trip}/expedition/met", status_code=204)
    def met(trip: UUID, db: DB, hidden: bool = False):
        rpc(db, "expedition_meet", target=str(trip), p_hidden=hidden)

    @api.post("/trips/{trip}/expedition/start")
    def start_expedition(trip: UUID, db: DB):
        return rpc(db, "expedition_start", target=str(trip))

    @api.post("/trips/{trip}/expedition/plan")
    def confirm_plan(trip: UUID, db: DB):
        return rpc(db, "expedition_plan", target=str(trip))

    @api.put("/trips/{trip}/expedition/quests/{slot}")
    def choose_quest(trip: UUID, slot: Literal["prep", "explore", "local", "memory"], body: Choice, db: DB):
        return rpc(db, "expedition_swap", target=str(trip), p_slot=slot, p_template=body.template)

    @api.post("/trips/{trip}/expedition/finish")
    def finish(trip: UUID, body: Finish, db: DB):
        return rpc(db, "expedition_finish", target=str(trip), p_anyway=body.anyway)

    return api

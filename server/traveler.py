"""A traveller's own level, home town and expeditions (202701020001).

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


Text = Annotated[str, Query(min_length=1, max_length=80)]


def router(authenticated):
    api = APIRouter(prefix="/v1")
    DB = Annotated[Database, Depends(authenticated)]

    def rpc(db, name, **body):
        return db.call("POST", "rpc/" + name, body=body)

    @api.get("/me/traveler")
    def traveler(db: DB):
        return rpc(db, "traveler")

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

    @api.post("/trips/{trip}/expedition/claim")
    def claim(trip: UUID, db: DB):
        return rpc(db, "expedition_claim", target=str(trip))

    @api.post("/trips/{trip}/expedition/swap/{slot}")
    def swap(trip: UUID, slot: Literal["prep", "explore", "local", "memory"], db: DB):
        return rpc(db, "expedition_swap", target=str(trip), p_slot=slot)

    return api

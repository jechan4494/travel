"""Validation shared by all FastAPI trip actions before calling PostgREST."""
from datetime import date, datetime, time, timedelta, timezone
from decimal import Decimal, InvalidOperation
from uuid import UUID
import math
import re

CATEGORIES = ("food", "cafe", "sight", "shop", "stay", "transport", "other")
PLACE_STATES = ("wish", "planned", "moving", "visited", "held")
PROOFS = ("auto", "gps", "photo", "record")  # "manual" is gone (202612250001): every quest needs a proof
HATS = ("none", "cap", "ribbon", "flower", "beanie", "crown")
QUEST_TYPES = ("visit", "food", "photo", "shop", "experience", "free")


def check(condition):
    if not condition:
        raise ValueError("invalid command")


def uid(value):
    check(isinstance(value, str) and str(UUID(value)) == value)


def validate_action(operation, payload):
    def integer(key, lower, upper):
        value = payload.get(key)
        check(type(value) is int and lower <= value <= upper)

    def text(key, size):
        value = payload.get(key)
        check(isinstance(value, str) and value.strip() and len(value) <= size)

    def decimal(key, digits):
        value = payload.get(key)
        check(isinstance(value, str) and len(value) <= 20 and
              re.fullmatch(r"[0-9]+(?:\.[0-9]{1," + str(digits) + "})?", value))
        try:
            result = Decimal(value)
        except InvalidOperation:
            raise ValueError("invalid amount") from None
        check(0 < result <= Decimal("1000000000000"))
        return result

    try:
        if operation in ("remove_member", "quest_edit", "quest_delete", "quest_status",
                         "item_done", "item_delete", "expense_delete", "note_delete", "place",
                         "spot_delete", "record_edit", "record_delete", "place_plan", "place_comment_delete",
                         "item_edit", "quest_done", "stop"):
            uid(payload.get("id"))
        if operation in ("visit", "schedule", "vote", "place_comment") or payload.get("saved_id") is not None:
            uid(payload.get("saved_id"))
        if payload.get("quest_id") is not None:
            uid(payload.get("quest_id"))
        if operation in ("schedule", "reorder") or payload.get("day") is not None:
            day = payload.get("day")
            check(isinstance(day, str) and date.fromisoformat(day).isoformat() == day)
        if operation in ("quest_edit", "quest_delete", "quest_status", "place_plan", "item_edit"):
            integer("revision", 1, 2147483647)
        if operation in ("quest_edit", "quest_create"):
            text("name", 80)
            for key, size in (("menu", 80), ("activity", 120)):
                if payload.get(key) is not None:
                    check(isinstance(payload[key], str) and len(payload[key]) <= size)
            if payload.get("budget") is not None or payload.get("budget_currency") is not None:
                decimal("budget", 3)
                check(isinstance(payload.get("budget_currency"), str)
                      and re.fullmatch("[A-Z]{3}", payload["budget_currency"]))
            integer("priority", 1, 5)
            integer("reward", 1, 10000)
            check(payload.get("kind") in ("MAIN", "SUB", "HIDDEN"))
            check(payload.get("category") is None or payload["category"] in QUEST_TYPES)
            # Who does it and how it is proven (202612240001).
            check(payload.get("target") in (None, "me", "members", "all"))
            check(payload.get("proof") is None or payload["proof"] in PROOFS)
            check(payload.get("together") is None or type(payload["together"]) is bool)
            people = payload.get("assignees")
            if people is not None:
                check(isinstance(people, list) and len(people) <= 50 and len(set(people)) == len(people))
                for person in people:
                    uid(person)
            check((payload.get("target") == "members") == bool(people))
        if operation == "quest_status":
            check(payload.get("status") in ("NOT_STARTED", "IN_PROGRESS", "COMPLETED", "SKIPPED"))
        if operation in ("reorder", "quest_reorder"):
            for key in ("before", "ids"):
                values = payload.get(key)
                check(isinstance(values, list) and 1 <= len(values) <= 1000)
                for value in values:
                    uid(value)
                check(len(set(values)) == len(values))
            check(set(payload["before"]) == set(payload["ids"]))
        if operation == "schedule":
            # A stop may have no time and no length yet (202701090001).
            check(payload.get("at") in (None, "next"))
            if payload.get("after") is not None:
                uid(payload["after"])
        if operation == "stop":
            check(payload.get("status") in ("done", "skipped", "open") and set(payload) <= {"id", "status", "gps", "at"})
            if payload.get("at") is not None:
                check(isinstance(payload["at"], str) and len(payload["at"]) <= 40)
                check(datetime.fromisoformat(payload["at"]).tzinfo is not None)
        if operation == "mine":
            check(payload and set(payload) <= {"id", "style", "day", "mark"})
            if payload.get("id") is not None:
                uid(payload["id"])
            check(payload.get("style") in (None, "plan", "free"))
            check(payload.get("mark") in (None, "briefed", "started", "ended", "resumed"))
            check((payload.get("mark") is None) == (payload.get("day") is None))
        if operation == "expense":
            text("category", 40)
            text("currency", 3)
            check(re.fullmatch("[A-Z]{3}", payload["currency"]))
            amount, rate = decimal("amount", 3), decimal("rate", 6)
            check(amount < 10**12 and rate < 10**10 and Decimal("0.5") <= amount * rate <= 10**12)
            check(payload["currency"] != "KRW" or rate == 1)
        if operation == "options":
            check("budget" in payload or "radius" in payload)
            if "budget" in payload:
                integer("budget", 0, 10**12)
            if "radius" in payload:
                integer("radius", 20, 500)
        if operation == "photo":
            text("path", 128)
            parts = payload["path"].split("/")
            check(len(parts) == 3 and parts[2].endswith(".jpg"))
            uid(parts[0])
            uid(parts[1])
            uid(parts[2][:-4])
        if operation == "spot":
            text("name", 80)
            check(payload.get("category") in CATEGORIES)
            for key, limit in (("lat", 90), ("lng", 180)):
                value = payload.get(key)
                check(type(value) in (int, float) and math.isfinite(value) and -limit <= value <= limit)
            ref = payload.get("osm_ref")
            check(ref is None or (isinstance(ref, str) and re.fullmatch(r"[A-Za-z0-9:._,-]{1,96}", ref)))
        if operation in ("place", "place_plan") and "category" in payload:
            check(payload["category"] in CATEGORIES)
        if operation == "spot" and payload.get("reason") is not None:
            check(isinstance(payload["reason"], str) and len(payload["reason"]) <= 300)
        if operation == "spot" and payload.get("favorite") is not None:
            check(type(payload["favorite"]) is bool)
        if operation == "place_plan":
            check(len(payload) >= 3)
            for key, size in (("reason", 300), ("memo", 1000), ("label", 80)):
                if payload.get(key) is not None:
                    check(isinstance(payload[key], str) and len(payload[key]) <= size)
            if payload.get("planned_day") is not None:
                day = payload["planned_day"]
                check(isinstance(day, str) and date.fromisoformat(day).isoformat() == day)
            if payload.get("planned_time") is not None:
                text("planned_time", 5)
                check(time.fromisoformat(payload["planned_time"]).strftime("%H:%M") == payload["planned_time"])
            if payload.get("cost") is not None or payload.get("cost_currency") is not None:
                decimal("cost", 3)
                check(isinstance(payload.get("cost_currency"), str) and re.fullmatch("[A-Z]{3}", payload["cost_currency"]))
            elif "cost" in payload:
                check(payload.get("cost_currency") is None)
            check(payload.get("status") is None or payload["status"] in PLACE_STATES)
        if operation == "cover_clear":
            check(not payload)
        if operation == "vote":
            check(type(payload.get("on")) is bool and len(payload) == 2)
        if operation == "place_comment":
            text("body", 500)
            check(len(payload) == 2)
        if operation in ("item_edit", "schedule"):
            check(payload.get("travel") in (None, "walk", "transit", "car"))
            if payload.get("starts") is not None:
                text("starts", 5)
                check(time.fromisoformat(payload["starts"]).strftime("%H:%M") == payload["starts"])
            if payload.get("minutes") is not None:
                integer("minutes", 1, 1440)
        if operation in ("record", "record_edit"):
            check(payload.get("kind") in ("food", "sight", "shop", "other"))
            check(type(payload.get("together")) is bool)
            if payload.get("title") is not None:
                text("title", 80)
            if payload.get("body") is not None:
                check(isinstance(payload["body"], str) and len(payload["body"]) <= 2000)
            if payload.get("rating") is not None:
                integer("rating", 1, 5)
            if payload.get("amount") is not None or payload.get("currency") is not None:
                decimal("amount", 3)
                check(isinstance(payload.get("currency"), str) and re.fullmatch("[A-Z]{3}", payload["currency"]))
            if payload.get("manual") is not None:
                check(type(payload["manual"]) is bool)
            if payload.get("activity") is not None:
                check(isinstance(payload["activity"], str) and len(payload["activity"]) <= 120)
            if payload.get("revisit") is not None:
                check(type(payload["revisit"]) is bool)
            if payload.get("visited_at") is not None:
                value = payload["visited_at"]
                check(isinstance(value, str) and len(value) <= 40)
                moment = datetime.fromisoformat(value)
                check(moment.tzinfo is not None)
                check(datetime(2000, 1, 1, tzinfo=timezone.utc) <= moment
                      <= datetime.now(timezone.utc) + timedelta(days=2))
        for field in ("once", "private", "share"):
            check(payload.get(field) is None or type(payload[field]) is bool)
        if operation in ("visit", "record") and payload.get("simulated") is not None:
            check(type(payload["simulated"]) is bool)
        if operation in ("visit", "stop") and payload.get("gps") is not None:
            # The fix the database checks against the place for a GPS-verified arrival.
            gps = payload["gps"]
            check(isinstance(gps, dict) and set(gps) <= {"lat", "lng", "accuracy"})
            check(type(gps.get("lat")) in (int, float) and -90 <= gps["lat"] <= 90)
            check(type(gps.get("lng")) in (int, float) and -180 <= gps["lng"] <= 180)
            check(gps.get("accuracy") is None or (type(gps["accuracy"]) in (int, float) and 0 <= gps["accuracy"] <= 100000))
        if operation == "comment":
            uid(payload.get("experience_id"))
            check(isinstance(payload.get("body"), str) and len(payload["body"]) <= 140 and len(payload) == 2)
        if operation == "avatar":
            avatar = payload.get("avatar")
            check(isinstance(avatar, dict) and set(avatar) <= {"body", "accent", "hat", "model"} and len(payload) == 1)
            check(avatar.get("model") in (None, "boy", "girl"))
            for key in ("body", "accent"):
                check(isinstance(avatar.get(key), str) and re.fullmatch("#[0-9A-Fa-f]{6}", avatar[key]))
            check(avatar.get("hat") in HATS)
        if operation == "photo" and payload.get("experience_id") is not None:
            uid(payload["experience_id"])
        if operation == "nickname":
            text("name", 40)
        if operation == "note":
            text("body", 5000)
        for action, field in (("item_done", "done"), ("visit", "manual"), ("photo", "cover")):
            if operation == action:
                check(type(payload.get(field)) is bool)
        for key in ("memo", "description", "label"):
            if key in payload and not (operation == "place_plan" and payload[key] is None):
                check(isinstance(payload[key], str) and len(payload[key]) <= (80 if key == "label" else 2000))
        check(not ({"user_id", "owner_id", "trip_id", "delta", "xp", "participants", "created_by"}
                   & payload.keys()))
    except (TypeError, KeyError, ValueError, OverflowError):
        raise ValueError("invalid command") from None

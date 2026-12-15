"""Validation shared by all FastAPI trip actions before calling PostgREST."""
from datetime import date, time
from decimal import Decimal, InvalidOperation
from uuid import UUID
import re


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
                         "item_done", "item_delete", "expense_delete", "note_delete", "place"):
            uid(payload.get("id"))
        if operation in ("visit", "schedule") or payload.get("saved_id") is not None:
            uid(payload.get("saved_id"))
        if operation in ("schedule", "reorder") or payload.get("day") is not None:
            day = payload.get("day")
            check(isinstance(day, str) and date.fromisoformat(day).isoformat() == day)
        if operation in ("quest_edit", "quest_delete", "quest_status"):
            integer("revision", 1, 2147483647)
        if operation in ("quest_edit", "quest_create"):
            text("name", 80)
            integer("priority", 1, 5)
            integer("reward", 1, 10000)
            check(payload.get("kind") in ("MAIN", "SUB", "HIDDEN"))
        if operation == "quest_status":
            check(payload.get("status") in ("NOT_STARTED", "IN_PROGRESS", "COMPLETED", "SKIPPED"))
        if operation == "reorder":
            for key in ("before", "ids"):
                values = payload.get(key)
                check(isinstance(values, list) and 1 <= len(values) <= 1000)
                for value in values:
                    uid(value)
                check(len(set(values)) == len(values))
            check(set(payload["before"]) == set(payload["ids"]))
        if operation == "schedule":
            integer("minutes", 1, 1440)
            text("starts", 5)
            check(time.fromisoformat(payload["starts"]).strftime("%H:%M") == payload["starts"])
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
        if operation == "nickname":
            text("name", 40)
        if operation == "note":
            text("body", 5000)
        for action, field in (("item_done", "done"), ("visit", "manual"), ("photo", "cover")):
            if operation == action:
                check(type(payload.get(field)) is bool)
        for key in ("memo", "description", "label"):
            if key in payload:
                check(isinstance(payload[key], str) and len(payload[key]) <= (80 if key == "label" else 2000))
        check(not ({"user_id", "owner_id", "trip_id", "delta", "xp", "participants"} & payload.keys()))
    except (TypeError, KeyError, ValueError, OverflowError):
        raise ValueError("invalid command") from None

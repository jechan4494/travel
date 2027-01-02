"""Outbound HTTP boundary. Only the caller's JWT can grant database access."""
import json
import os
import re
from http.client import HTTPException
from urllib.error import HTTPError, URLError
from urllib.parse import urlencode
from urllib.request import HTTPRedirectHandler, Request, build_opener
from uuid import UUID


class Failure(Exception):
    def __init__(self, status: int, code: str | None = None):
        self.status = status
        self.code = code
        super().__init__(f"HTTP {status}")


class NoRedirect(HTTPRedirectHandler):
    def redirect_request(self, *args, **kwargs):
        return None


def send(method, url, headers, body=None):
    data = None if body is None else json.dumps(body).encode()
    request = Request(url, data=data, method=method, headers={
        **headers, "Content-Type": "application/json", "Accept": "application/json",
    })
    try:
        with build_opener(NoRedirect()).open(request, timeout=8) as response:
            raw = response.read()
            return json.loads(raw) if raw else None
    except HTTPError as exc:
        exc.close()
        raise Failure(exc.code if exc.code in (400, 401, 403, 404, 409, 422, 429) else 502) from None
    except (OSError, URLError, HTTPException, ValueError):
        raise Failure(502) from None


def settings():
    url = os.getenv("SUPABASE_URL", "").strip().rstrip("/")
    key = os.getenv("SUPABASE_PUBLISHABLE_KEY", "").strip()
    # A local Supabase (supabase start, or the E2E stack) speaks plain HTTP on this computer; never in production.
    local = os.getenv("APP_ENV", "development") != "production" and re.fullmatch(r"http://(127\.0\.0\.1|localhost):\d+", url)
    if not (re.fullmatch(r"https://[a-zA-Z0-9.-]+", url) or local) or not key.startswith("sb_publishable_"):
        raise Failure(503)
    return url, key


class Database:
    def __init__(self, token: str):
        if not re.fullmatch(r"[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+", token):
            raise Failure(401)
        self.base, key = settings()
        self.headers = {"apikey": key, "Authorization": f"Bearer {token}"}
        user = send("GET", self.base + "/auth/v1/user", self.headers)
        try:
            self.uid = str(UUID(user["id"]))
        except (TypeError, KeyError, ValueError, AttributeError):
            raise Failure(401) from None

    def call(self, method, resource, params=None, body=None):
        url = self.base + "/rest/v1/" + resource
        if params:
            url += "?" + urlencode(params)
        headers = dict(self.headers)
        if method != "GET" and not resource.startswith("rpc/"):
            headers["Prefer"] = "return=representation"
        return send(method, url, headers, body)

    def reserve_places_call(self, operation, sku, quota_settings):
        # Only the FastAPI process can reserve the shared project budget. If clients
        # could call this RPC directly, they could drain the quota without calling Google.
        key = os.getenv("SUPABASE_SECRET_KEY", "").strip()
        if not key:
            raise Failure(503)
        return send("POST", self.base + "/rest/v1/rpc/take_places_call", {
            "apikey": key, "Authorization": f"Bearer {key}",
        }, quota_settings.rpc_payload(operation, sku, self.uid))

    def place_intro(self, function, **body):
        # Shared texts and the daily budget belong to the server alone.
        key = os.getenv("SUPABASE_SECRET_KEY", "").strip()
        if not key:
            raise Failure(503)
        return send("POST", self.base + "/rest/v1/rpc/" + function, {"apikey": key, "Authorization": f"Bearer {key}"}, body)

    def places_usage(self):
        return self.call("POST", "rpc/places_usage", body={"p_user_id": self.uid})

    def trips(self):
        return self.call("GET", "trips", {"order": "start_date.asc,id.asc"})

    def create(self, data):
        return self.call("POST", "trips", body={**data, "owner_id": self.uid})[0]

    def change(self, trip: UUID, revision: int, data=None):
        rows = self.call("DELETE" if data is None else "PATCH", "trips", {
            "id": f"eq.{trip}", "revision": f"eq.{revision}", "owner_id": f"eq.{self.uid}",
        }, data)
        if not rows:
            raise Failure(409)
        return rows[0]

    def saved(self, trip: UUID):
        return self.call("GET", "saved_places", {
            "select": "id,places(google_id)", "trip_id": f"eq.{trip}", "order": "created_at.asc",
        })

    def save(self, trip: UUID, place_id: str):
        if not self.call("GET", "trips", {"id": f"eq.{trip}", "select": "id"}):
            raise Failure(404)
        self.call("POST", "rpc/save_place", body={"target": str(trip), "google": place_id})

    def remove(self, trip: UUID, saved_id: UUID):
        rows = self.call("DELETE", "saved_places", {
            "id": f"eq.{saved_id}", "trip_id": f"eq.{trip}",
        })
        if not rows:
            raise Failure(404)

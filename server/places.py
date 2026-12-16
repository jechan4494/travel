import os
from urllib.parse import urlencode

from .gateway import Failure, send
from .places_quota import POLICIES, settings_for

FIELDS = ("id", "displayName", "formattedAddress", "location", "attributions")


def authorize(db, operation, sku):
    key = os.getenv("GOOGLE_PLACES_API_KEY", "").strip()
    if not key:
        raise Failure(503)
    try:
        settings = settings_for(sku)
    except ValueError:
        raise Failure(503, "quota_configuration") from None
    reservation = db.reserve_places_call(operation, sku, settings)
    if not isinstance(reservation, dict):
        raise Failure(502, "quota_unavailable")
    if reservation.get("allowed") is not True:
        raise Failure(429, str(reservation.get("reason") or "quota_reached"))
    return key


def photo(db, name):
    result = send("GET", "https://places.googleapis.com/v1/" + name +
                  "/media?maxWidthPx=800&skipHttpRedirect=true",
                  {"X-Goog-Api-Key": authorize(db, "photo", "place_details_photos")})
    uri = result.get("photoUri") if isinstance(result, dict) else None
    if not isinstance(uri, str) or not uri.startswith("https://"):
        raise Failure(502)
    return {"uri": uri}


def search(db, query):
    detail = "id" in query
    suggest = "input" in query
    nearby = "center" in query
    operation = "autocomplete" if suggest else "place_details" if detail else "nearby_search" if nearby else "text_search"
    if suggest:
        sku = "autocomplete_requests"
    elif detail and (query.get("fields") == "reviews" or query.get("session")):
        # Google bills an Autocomplete session ending in a Pro/Enterprise Details
        # request at the Enterprise + Atmosphere Details SKU.
        sku = "place_details_enterprise_atmosphere"
    elif detail:
        sku = "place_details_enterprise"
    elif nearby:
        sku = "nearby_search_pro"
    else:
        sku = "text_search_pro"
    key = authorize(db, operation, sku)
    if suggest:
        path = ":autocomplete"
        payload = {"input": query["input"], "sessionToken": query["session"], "languageCode": "ko"}
    elif detail:
        path = "/" + query["id"] + "?languageCode=ko"
        if "session" in query:
            path += "&" + urlencode({"sessionToken": query["session"]})
        payload = None
    elif "center" in query:
        path = ":searchNearby"
        payload = {
            "languageCode": "ko", "includedTypes": [query["category"]], "maxResultCount": 12,
            "locationRestriction": {"circle": {"center": query["center"], "radius": 1000}},
        }
    else:
        path = ":searchText"
        payload = {"languageCode": "ko", "textQuery": query["text"], "pageSize": 6}
    mask = ",".join(field if detail else "places." + field for field in FIELDS)
    if suggest:
        mask = "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text"
    elif detail:
        if query.get("fields", "details") == "reviews":
            mask = "id,reviews"
        else:
            mask += ",rating,userRatingCount,regularOpeningHours.weekdayDescriptions,photos"
    try:
        result = send("GET" if detail else "POST", "https://places.googleapis.com/v1/places" + path,
                      {"X-Goog-Api-Key": key, "X-Goog-FieldMask": mask}, payload)
    except Failure as exc:
        if exc.status == 429:
            raise Failure(429, "provider_rate_limit") from None
        raise Failure(502, "places_upstream") from None
    if not isinstance(result, dict):
        raise Failure(502)
    if suggest:
        return [{"id": p["placeId"], "label": p["text"]["text"]}
                for item in result.get("suggestions", [])
                if (p := item.get("placePrediction")) and p.get("placeId") and p.get("text", {}).get("text")]
    if detail and query.get("fields", "details") == "details":
        result["photos"] = result.get("photos", [])
    return [result] if detail else result.get("places", [])


def usage(db):
    result = db.places_usage()
    if not isinstance(result, dict):
        raise Failure(502)
    skus = {}
    for sku, defaults in POLICIES.items():
        settings = settings_for(sku)
        counts = result.get("skus", {}).get(sku, {})
        used = int(counts.get("monthlyUsed", 0))
        warning_limit = min(settings.sku_free_limit, settings.sku_monthly_limit)
        percent = min(100, round(100 * used / warning_limit)) if warning_limit else 100
        skus[sku] = {
            **settings.usage_json(),
            "dailyUsed": int(counts.get("dailyUsed", 0)),
            "monthlyUsed": used,
            "freeUsePercent": min(100, round(100 * used / settings.sku_free_limit)),
            "appLimitUsePercent": percent,
            "warnings": [n for n in (70, 90, 100) if percent >= n],
            "estimatedMonthlyCostUsd": round(
                max(0, used - settings.sku_free_limit) * float(settings.usd_per_1000) / 1000, 4
            ),
        }
    result["skus"] = skus
    result["limits"] = {
        "userDailyLimit": settings_for("text_search_pro").user_daily_limit,
        "globalDailyLimit": settings_for("text_search_pro").global_daily_limit,
        "globalMonthlyLimit": settings_for("text_search_pro").global_monthly_limit,
    }
    return result

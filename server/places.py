import os
from .gateway import Failure, send

FIELDS = ("id", "displayName", "formattedAddress", "location", "attributions")


def authorize(db):
    key = os.getenv("GOOGLE_PLACES_API_KEY", "").strip()
    if not key:
        raise Failure(503)
    if db.call("POST", "rpc/take_search", body={}) is not True:
        raise Failure(429)
    return key


def photo(db, name):
    result = send("GET", "https://places.googleapis.com/v1/" + name +
                  "/media?maxWidthPx=800&skipHttpRedirect=true", {"X-Goog-Api-Key": authorize(db)})
    uri = result.get("photoUri") if isinstance(result, dict) else None
    if not isinstance(uri, str) or not uri.startswith("https://"):
        raise Failure(502)
    return {"uri": uri}


def search(db, query):
    key = authorize(db)
    detail = "id" in query
    suggest = "input" in query
    if suggest:
        path = ":autocomplete"
        payload = {"input": query["input"], "sessionToken": query["session"], "languageCode": "ko"}
    elif detail:
        path = "/" + query["id"] + "?languageCode=ko"
        if "session" in query:
            path += "&sessionToken=" + query["session"]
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
        mask += ",rating,regularOpeningHours.weekdayDescriptions,photos"
    try:
        result = send("GET" if detail else "POST", "https://places.googleapis.com/v1/places" + path,
                      {"X-Goog-Api-Key": key, "X-Goog-FieldMask": mask}, payload)
    except Failure as exc:
        raise Failure(429 if exc.status == 429 else 502) from None
    if not isinstance(result, dict):
        raise Failure(502)
    if suggest:
        return [{"id": p["placeId"], "label": p["text"]["text"]}
                for item in result.get("suggestions", [])
                if (p := item.get("placePrediction")) and p.get("placeId") and p.get("text", {}).get("text")]
    if detail:
        photos = result.pop("photos", [])
        if photos:
            result["photo"] = photos[0]
    return [result] if detail else result.get("places", [])

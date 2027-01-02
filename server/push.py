"""Expo push delivery for stored notifications.

After a write that may notify someone, FastAPI claims undelivered notifications with the server secret key
(public.claim_push marks each one, so it is pushed at most once) and sends them to Expo's push service.
In-app delivery does not depend on this: phones and browsers also receive every notification through
Supabase Realtime and read the inbox on launch. Disabled when EXPO_PUSH_ENABLED=0 or no secret key is set.
"""
import json
import logging
import os
import threading
from urllib.error import HTTPError, URLError
from urllib.request import Request, urlopen

from .gateway import Failure, send, settings

EXPO_URL = "https://exp.host/--/api/v2/push/send"
log = logging.getLogger("tripquest.push")
_lock = threading.Lock()


def text(item: dict) -> tuple[str, str]:
    """Korean title and body for a notification row from claim_push."""
    who = item.get("actor") or "여행 메이트"
    trip = item.get("trip") or "여행"
    name = (item.get("payload") or {}).get("name") or ""
    kind = item.get("kind")
    if kind == "friend_request":
        return "친구 요청", f"{who}님이 친구 요청을 보냈어요."
    if kind == "friend_accepted":
        return "친구가 되었어요", f"{who}님이 친구 요청을 수락했어요."
    if kind == "trip_invite":
        return "여행 초대", f"{who}님이 {name or trip}에 초대했어요!"
    if kind == "trip_joined":
        return trip, f"{who}님이 여행에 참여했어요."
    if kind == "join_request":
        return trip, f"{who}님이 여행 참여를 요청했어요."
    if kind == "place_added":
        return trip, f"여행 메이트가 새로운 장소를 발견했어요: {name}" if name else "여행 메이트가 새로운 장소를 추가했어요."
    if kind == "schedule_changed":
        return trip, f"{who}님이 일정을 바꿨어요."
    if kind == "quest_created":
        return trip, f"새 퀘스트: {name}"
    if kind == "quest_completed":
        return trip, f"여행 메이트가 {name} 퀘스트를 완료했어요!"
    if kind == "quest_proposed":
        return trip, f"{who}님이 새로운 퀘스트를 제안했어요: {name}"
    if kind == "quest_answered":
        accepted = (item.get("payload") or {}).get("accepted")
        return trip, f"{who}님이 「{name}」 제안을 " + ("수락했어요. 같이 해요!" if accepted else "다음으로 미뤘어요.")
    note = (item.get("payload") or {}).get("note") or ""
    if kind == "place_asked":
        return f"{who}님이 물어봤어요", f"여기 어때? 「{name}」" + (f" {note}" if note else "")
    if kind == "place_answered":
        accepted = (item.get("payload") or {}).get("accepted")
        return trip, f"{who}님: 「{name}」 " + ("좋아! 들를 곳에 추가했어요." if accepted else "이번에는 글쎄요.")
    if kind == "place_comment":
        return f"{who}님 · {name}", note or "메시지를 남겼어요."
    if kind == "trip_started":
        return trip, "여행이 시작됐어요! 지도를 열어 보세요."
    if kind == "trip_ended":
        return trip, "여행이 끝났어요. 위치 공유도 멈췄어요."
    return "TripQuest", "새 알림이 있어요."


def messages(batch: list[dict]) -> list[dict]:
    out = []
    for item in batch:
        title, body = text(item)
        for token in item.get("tokens") or []:
            out.append({"to": token, "title": title, "body": body, "sound": "default",
                        "data": {"id": item.get("id"), "kind": item.get("kind"), "trip_id": item.get("trip_id"),
                                 "ref_id": item.get("ref_id")}})
    return out


def _post(chunk: list[dict]) -> list[dict]:
    headers = {"Content-Type": "application/json", "Accept": "application/json"}
    token = os.getenv("EXPO_ACCESS_TOKEN", "").strip()
    if token:
        headers["Authorization"] = "Bearer " + token
    request = Request(EXPO_URL, data=json.dumps(chunk).encode(), method="POST", headers=headers)
    with urlopen(request, timeout=10) as response:
        return json.loads(response.read() or b"{}").get("data") or []


def flush(limit: int = 100) -> int:
    """Claims and sends one batch. Returns the number of push messages sent. Never raises."""
    key = os.getenv("SUPABASE_SECRET_KEY", "").strip()
    if not key or os.getenv("EXPO_PUSH_ENABLED", "1") == "0" or not _lock.acquire(blocking=False):
        return 0
    try:
        base, _ = settings()
        headers = {"apikey": key, "Authorization": f"Bearer {key}"}
        batch = send("POST", base + "/rest/v1/rpc/claim_push", headers, {"batch": limit}) or []
        out = messages(batch)
        sent = 0
        for start in range(0, len(out), 100):
            chunk = out[start:start + 100]
            try:
                tickets = _post(chunk)
            except (HTTPError, URLError, OSError, ValueError) as exc:
                log.warning("expo push failed: %s", exc)
                continue
            sent += len(chunk)
            for message, ticket in zip(chunk, tickets):
                if (ticket.get("details") or {}).get("error") == "DeviceNotRegistered":
                    try:
                        send("POST", base + "/rest/v1/rpc/forget_push_token", headers, {"token": message["to"]})
                    except Failure:
                        pass
        return sent
    except Failure as exc:
        log.warning("claim_push failed: HTTP %s", exc.status)
        return 0
    finally:
        _lock.release()

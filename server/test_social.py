from unittest import TestCase
from unittest.mock import Mock, patch
from fastapi.testclient import TestClient
from server import push
from server.commands import validate_action
from server.main import app, authenticated

USER = "00000000-0000-4000-8000-0000000000b2"
TRIP = "00000000-0000-4000-8000-0000000000f1"


class Social(TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.db = Mock()
        self.db.call.return_value = {"ok": True}
        app.dependency_overrides[authenticated] = lambda: self.db
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)
        flush = patch("server.push.flush", return_value=0)
        self.flush = flush.start()
        self.addCleanup(flush.stop)

    def rpc(self):
        method, path = self.db.call.call_args.args
        return path, self.db.call.call_args.kwargs["body"]

    def test_private(self):
        app.dependency_overrides.clear()
        for path in ("/v1/me", "/v1/friends", "/v1/notifications", "/v1/invitations"):
            self.assertEqual(self.client.get(path).status_code, 401)

    def test_profile_and_look(self):
        body = {"nickname": "찬", "gender": "male", "onboarded": True,
                "look": {"base": "chibi", "hair": "bob", "hairColor": "mint", "kind": "bear", "fur": "honey", "accent": "#7FB3D5"}}
        self.assertEqual(self.client.put("/v1/me", json=body).status_code, 200)
        path, sent = self.rpc()
        self.assertEqual(path, "rpc/save_profile")
        self.assertEqual(sent["changes"]["look"], body["look"])
        for bad in ({}, {"nickname": ""}, {"gender": "x"}, {"look": {"base": "dragon"}}, {"look": {"base": "travel", "appearanceGender": "none"}},
                    {"look": {"base": "travel", "characterId": "../popo"}}, {"look": {"base": "travel", "level": "99"}},
                    {"look": {"base": "chibi", "hair": "../x"}}, {"user_id": USER},
                    {"photo_path": "someone/else.jpg"}, {"onboarded": "yes"}):
            self.assertEqual(self.client.put("/v1/me", json=bad).status_code, 422, bad)

    def test_friend_flow(self):
        self.assertEqual(self.client.post("/v1/friends/find", json={"code": "chan-7k29"}).status_code, 200)
        self.assertEqual(self.rpc(), ("rpc/find_friend", {"code": "CHAN-7K29"}))
        for code in ("CHAN7K29", "C-7K29", "CHAN-7K2", "' or 1=1"):
            self.assertEqual(self.client.post("/v1/friends/find", json={"code": code}).status_code, 422)
        self.assertEqual(self.client.post("/v1/friends/requests", json={"user_id": USER, "relation": "lover"}).status_code, 200)
        self.assertEqual(self.rpc(), ("rpc/request_friend", {"target": USER, "relation": "lover"}))
        self.flush.assert_called()
        self.assertEqual(self.client.post("/v1/friends/requests", json={"user_id": "x"}).status_code, 422)
        self.assertEqual(self.client.post(f"/v1/friends/requests/{USER}", json={"accept": True}).status_code, 200)
        self.assertEqual(self.client.put(f"/v1/friends/{USER}", json={"relation": "family"}).status_code, 204)
        self.assertEqual(self.client.put(f"/v1/friends/{USER}", json={"relation": "boss"}).status_code, 422)
        self.assertEqual(self.client.post(f"/v1/blocks/{USER}").status_code, 204)
        self.assertEqual(self.rpc(), ("rpc/block_user", {"target": USER}))

    def test_trip_invites_and_codes(self):
        self.db.call.return_value = 2
        r = self.client.post(f"/v1/trips/{TRIP}/invitations", json={"users": [USER]})
        self.assertEqual(r.json(), {"invited": 2})
        self.assertEqual(self.client.post(f"/v1/trips/{TRIP}/invitations", json={"users": []}).status_code, 422)
        self.assertEqual(self.client.post(f"/v1/trips/{TRIP}/code", json={"hours": 24, "max_uses": 3}).status_code, 200)
        self.assertEqual(self.rpc()[1], {"target": TRIP, "hours": 24, "max_uses": 3, "approval": True})
        for bad in ({"hours": 0}, {"hours": 10000}, {"max_uses": 51}):
            self.assertEqual(self.client.post(f"/v1/trips/{TRIP}/code", json=bad).status_code, 422)
        self.assertEqual(self.client.post("/v1/codes/join", json={"code": "osaka-x7k29p"}).status_code, 200)
        self.assertEqual(self.rpc(), ("rpc/join_trip_code", {"code": "OSAKA-X7K29P"}))
        self.assertEqual(self.client.post("/v1/codes/preview", json={"code": "0123456789abcdef0123"}).status_code, 422)
        self.assertEqual(self.client.put(f"/v1/trips/{TRIP}/status", json={"status": "ACTIVE"}).status_code, 200)
        self.assertEqual(self.client.put(f"/v1/trips/{TRIP}/status", json={"status": "DONE"}).status_code, 422)

    def test_location_settings(self):
        self.assertEqual(self.client.put(f"/v1/trips/{TRIP}/location-settings", json={"consent": True}).status_code, 200)
        self.assertEqual(self.rpc(), ("rpc/location_prefs", {"target": TRIP, "changes": {"consent": True}}))
        for bad in ({}, {"hide_minutes": -1}, {"hide_minutes": 2000}, {"consent": "true"}, {"lat": 1}):
            self.assertEqual(self.client.put(f"/v1/trips/{TRIP}/location-settings", json=bad).status_code, 422, bad)

    def test_notifications(self):
        self.assertEqual(self.client.get("/v1/notifications").status_code, 200)
        self.assertEqual(self.client.get("/v1/notifications?before=nope").status_code, 422)
        self.assertEqual(self.client.post("/v1/notifications/read", json={}).status_code, 200)
        self.assertEqual(self.rpc(), ("rpc/read_notifications", {"ids": None}))
        self.assertEqual(self.client.put("/v1/notifications/settings", json={"muted": ["quest_created"], "push": False}).status_code, 200)
        self.assertEqual(self.client.put("/v1/notifications/settings", json={"muted": ["spam"]}).status_code, 422)
        token = {"token": "ExponentPushToken[abcdefghijkl]", "platform": "android"}
        self.assertEqual(self.client.post("/v1/push-tokens", json=token).status_code, 204)
        self.assertEqual(self.client.post("/v1/push-tokens", json={"token": "not-a-token-at-all"}).status_code, 422)


class Actions(TestCase):
    def test_new_operations(self):
        place = "00000000-0000-4000-8000-0000000000aa"
        validate_action("place_plan", {"id": place, "revision": 1, "planned_day": "2028-01-02", "planned_time": "12:30",
                                       "cost": "3000", "cost_currency": "JPY", "status": "planned", "reason": "맛집"})
        validate_action("vote", {"saved_id": place, "on": True})
        validate_action("place_comment", {"saved_id": place, "body": "가자"})
        validate_action("item_edit", {"id": place, "revision": 2, "starts": "09:00", "minutes": 60})
        validate_action("quest_done", {"id": place})
        validate_action("quest_create", {"name": "q", "kind": "SUB", "priority": 3, "reward": 10, "target": "members",
                                         "assignees": [place], "proof": "photo", "together": True})
        for operation, payload in (
            ("place_plan", {"id": place, "revision": 1, "status": "gone"}),
            ("place_plan", {"id": place, "revision": 1, "cost": "10"}),
            ("place_plan", {"id": place, "revision": 1, "planned_time": "25:00"}),
            ("vote", {"saved_id": place, "on": "yes"}),
            ("place_comment", {"saved_id": place, "body": " "}),
            ("quest_create", {"name": "q", "kind": "SUB", "priority": 3, "reward": 10, "target": "members"}),
            ("quest_create", {"name": "q", "kind": "SUB", "priority": 3, "reward": 10, "proof": "dance"}),
            # No quest finishes on a bare button press any more (202612250001).
            ("quest_create", {"name": "q", "kind": "SUB", "priority": 3, "reward": 10, "proof": "manual"}),
            ("quest_done", {"id": place, "xp": 100}),
        ):
            with self.subTest(operation=operation, payload=payload), self.assertRaises(ValueError):
                validate_action(operation, payload)


class Push(TestCase):
    def test_messages(self):
        batch = [{"id": "n1", "kind": "trip_invite", "actor": "찬", "trip": "오사카", "payload": {"name": "오사카 여행"},
                  "tokens": ["ExponentPushToken[a]", "ExponentPushToken[b]"]},
                 {"id": "n2", "kind": "friend_request", "actor": "혜지", "tokens": []}]
        out = push.messages(batch)
        self.assertEqual(len(out), 2)
        self.assertEqual(out[0]["body"], "찬님이 오사카 여행에 초대했어요!")
        self.assertEqual(push.text(batch[1])[1], "혜지님이 친구 요청을 보냈어요.")

    @patch.dict("os.environ", {"SUPABASE_SECRET_KEY": ""})
    def test_disabled_without_secret(self):
        self.assertEqual(push.flush(), 0)

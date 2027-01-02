from unittest import TestCase
from unittest.mock import Mock
from unittest.mock import patch
from fastapi.testclient import TestClient
from server.main import app, authenticated
from server.gateway import Failure


class Routes(TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)

    def test_private(self):
        self.assertEqual(self.client.get("/health").status_code, 200)
        self.assertEqual(self.client.get("/v1/trips").status_code, 401)
        self.assertEqual(self.client.post("/v1/places/search", json={"text": "Seoul"}).status_code, 401)

    @patch("server.gateway.settings", return_value=("https://test.invalid", "sb_publishable_test"))
    @patch("server.gateway.send", side_effect=Failure(401))
    def test_forged_or_expired_bearer_is_rejected_before_route(self, send, _settings):
        for token in ("expired.signature.token", "forged.signature.token"):
            response = self.client.get("/v1/trips", headers={"Authorization": f"Bearer {token}"})
            self.assertEqual(response.status_code, 401)
        self.assertEqual(send.call_count, 2)
        self.assertTrue(all(call.args[1].endswith("/auth/v1/user") for call in send.call_args_list))

    def test_quota_returns_friendly_429(self):
        db = Mock()
        db.trips.side_effect = Failure(429, "user_daily_limit")
        app.dependency_overrides[authenticated] = lambda: db
        response = self.client.get("/v1/trips")
        self.assertEqual(response.status_code, 429)
        self.assertEqual(response.json()["error"], "user_daily_limit")
        self.assertIn("내일", response.json()["message"])

    def test_editing_a_quest_with_every_field_is_accepted(self):
        """The quest form sends 18 fields; a limit of 16 used to refuse every edit."""
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        db.call.return_value = {}
        quest = "c0f346c5-b38f-471f-a3b7-622123fd359d"
        payload = dict(id=quest, revision=1, name="A", description="", kind="SUB", priority=3, reward=100, saved_id=None,
                       day=None, menu=None, activity=None, category="free", budget=None, budget_currency=None,
                       target="all", assignees=[], proof="auto", together=False)
        body = {"request_id": quest, "operation": "quest_edit", "payload": payload}
        self.assertLess(self.client.post(f"/v1/trips/{quest}/actions", json=body).status_code, 300)

    def test_validation(self):
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        for body in [{}, {"id": "../bad"}, {"id": "abc", "text": "abc"},
                     {"center": {"latitude": 91, "longitude": 0}, "category": "store"}]:
            result = self.client.post("/v1/places/search", json=body)
            self.assertEqual(result.status_code, 422)
            self.assertEqual(result.headers["cache-control"], "no-store")
        db.call.assert_not_called()

    def test_create_and_list(self):
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        data = dict(name="A", city="B", country="C", timezone="UTC",
                    start_date="2028-01-01", end_date="2028-01-02")
        db.create.return_value = data
        db.trips.return_value = [data]
        self.assertEqual(self.client.post("/v1/trips", json=data).status_code, 201)
        self.assertEqual(self.client.get("/v1/trips").json(), [data])
        for patch in [{"owner_id": "x"}, {"end_date": "2027-01-01"}, {"timezone": "invalid/zone"}]:
            self.assertEqual(self.client.post("/v1/trips", json=data | patch).status_code, 422)

    def test_join_requests(self):
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        trip, user = "7f6a3016-ccfa-4cd2-8989-1fa057bcd441", "00000000-0000-4000-8000-000000000052"
        db.call.return_value = {"pending": True}
        self.assertEqual(self.client.post("/v1/join", json={"code": "0123456789abcdefabcd"}).json(), {"pending": True})
        db.call.assert_called_with("POST", "rpc/redeem_invite", body={"code": "0123456789abcdefabcd"})
        self.client.get("/v1/join")
        db.call.assert_called_with("POST", "rpc/my_join_requests", body={})
        self.client.get(f"/v1/trips/{trip}/requests")
        db.call.assert_called_with("POST", "rpc/join_requests", body={"target": trip})
        self.client.post(f"/v1/trips/{trip}/requests/{user}", json={"accept": True})
        db.call.assert_called_with("POST", "rpc/answer_join", body={"target": trip, "requester": user, "accept": True})
        db.call.reset_mock()
        for body in [{}, {"accept": "yes"}, {"accept": True, "extra": 1}]:
            self.assertEqual(self.client.post(f"/v1/trips/{trip}/requests/{user}", json=body).status_code, 422)
        self.assertEqual(self.client.post(f"/v1/trips/{trip}/requests/not-a-uuid", json={"accept": True}).status_code, 422)
        db.call.assert_not_called()

    def test_proposals(self):
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        trip, mate = "7f6a3016-ccfa-4cd2-8989-1fa057bcd441", "00000000-0000-4000-8000-000000000072"
        proposal = "00000000-0000-4000-8000-0000000000aa"
        db.call.return_value = {"id": proposal}
        draft = {"name": "글리코상 앞에서 같이 사진 찍기", "category": "photo"}
        self.assertEqual(self.client.post(f"/v1/trips/{trip}/proposals", json={"to": mate, "draft": draft}).status_code, 200)
        db.call.assert_called_with("POST", "rpc/propose_quest", body={"target": trip, "recipient": mate, "draft": {
            "name": "글리코상 앞에서 같이 사진 찍기", "category": "photo", "proof": "auto", "description": ""}})
        self.client.get(f"/v1/trips/{trip}/proposals")
        db.call.assert_called_with("POST", "rpc/trip_proposals", body={"target": trip})
        self.client.post(f"/v1/proposals/{proposal}", json={"accept": True})
        db.call.assert_called_with("POST", "rpc/answer_quest_proposal", body={"proposal": proposal, "accept": True})
        self.client.delete(f"/v1/proposals/{proposal}")
        db.call.assert_called_with("POST", "rpc/cancel_quest_proposal", body={"proposal": proposal})
        db.call.reset_mock()
        # The proposer cannot pick the reward, a kind that does not exist, or an empty name.
        for body in [{"to": mate, "draft": draft | {"reward": 9999}}, {"to": mate, "draft": draft | {"category": "bogus"}},
                     {"to": mate, "draft": {"name": ""}}, {"to": "x", "draft": draft}, {"draft": draft}]:
            self.assertEqual(self.client.post(f"/v1/trips/{trip}/proposals", json=body).status_code, 422)
        self.assertEqual(self.client.post(f"/v1/proposals/{proposal}", json={"accept": "yes"}).status_code, 422)
        db.call.assert_not_called()

    def test_place_asks(self):
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        trip, place, ask = ("7f6a3016-ccfa-4cd2-8989-1fa057bcd441", "00000000-0000-4000-8000-0000000000bb",
                            "00000000-0000-4000-8000-0000000000cc")
        db.call.return_value = {"id": ask}
        self.assertEqual(self.client.post(f"/v1/trips/{trip}/asks", json={"saved_id": place, "note": " 들르자 ", "day": "2028-01-02"}).status_code, 200)
        db.call.assert_called_with("POST", "rpc/ask_place", body={"target": trip, "place": place, "note": "들르자", "day": "2028-01-02"})
        self.client.get(f"/v1/trips/{trip}/asks")
        db.call.assert_called_with("POST", "rpc/trip_place_asks", body={"target": trip})
        self.client.post(f"/v1/asks/{ask}", json={"accept": False})
        db.call.assert_called_with("POST", "rpc/answer_place_ask", body={"ask": ask, "yes": False})
        self.client.delete(f"/v1/asks/{ask}")
        db.call.assert_called_with("POST", "rpc/cancel_place_ask", body={"ask": ask})
        db.call.reset_mock()
        for body in [{}, {"saved_id": "x"}, {"saved_id": place, "note": "가" * 201}, {"saved_id": place, "to": place}]:
            self.assertEqual(self.client.post(f"/v1/trips/{trip}/asks", json=body).status_code, 422)
        db.call.assert_not_called()

    def test_stays_and_day(self):
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        trip, place = "7f6a3016-ccfa-4cd2-8989-1fa057bcd441", "00000000-0000-4000-8000-0000000000bb"
        db.call.return_value = []
        stay = {"saved_id": place, "check_in": "2028-01-01", "check_out": "2028-01-03", "check_in_time": "15:00", "booking": "AB-1"}
        self.assertEqual(self.client.put(f"/v1/trips/{trip}/stays", json=stay).status_code, 200)
        db.call.assert_called_with("POST", "rpc/stay_save", body={"target": trip, "changes": stay})
        self.client.get(f"/v1/trips/{trip}/stays")
        db.call.assert_called_with("POST", "rpc/trip_stays", body={"target": trip})
        self.client.get(f"/v1/trips/{trip}/days/2028-01-02")
        db.call.assert_called_with("POST", "rpc/day_summary", body={"target": trip, "day": "2028-01-02"})
        db.call.reset_mock()
        for body in [stay | {"check_out": "2028-01-01"}, stay | {"check_in_time": "25:00"}, stay | {"booking": "x" * 301},
                     {"check_in": "2028-01-01"}, stay | {"trip_id": trip}]:
            self.assertEqual(self.client.put(f"/v1/trips/{trip}/stays", json=body).status_code, 422)
        self.assertEqual(self.client.get(f"/v1/trips/{trip}/days/not-a-day").status_code, 422)
        db.call.assert_not_called()

    def test_itinerary_plan(self):
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        db.call.return_value = {}
        url = "/v1/trips/7f6a3016-ccfa-4cd2-8989-1fa057bcd441/items/00000000-0000-4000-8000-0000000000cc"
        change = {"request_id": "00000000-0000-4000-8000-0000000000dd", "revision": 2, "fixed": True, "day": "2028-01-02"}
        self.assertEqual(self.client.put(url, json=change).status_code, 200)
        db.call.assert_called_with("POST", "rpc/item_plan", body={"target": "7f6a3016-ccfa-4cd2-8989-1fa057bcd441",
                                                                 "item": "00000000-0000-4000-8000-0000000000cc", "changes": change})
        db.call.reset_mock()
        for body in [change | {"fixed": "yes"}, change | {"revision": 0}, change | {"day": "soon"}, change | {"position": 1}, {"fixed": True}]:
            self.assertEqual(self.client.put(url, json=body).status_code, 422)
        db.call.assert_not_called()

    def test_locations(self):
        db = Mock()
        app.dependency_overrides[authenticated] = lambda: db
        trip = "7f6a3016-ccfa-4cd2-8989-1fa057bcd441"
        db.call.return_value = []
        self.assertEqual(self.client.put(f"/v1/trips/{trip}/location", json={"lat": 36.1, "lng": 128.3, "accuracy": 12}).status_code, 200)
        db.call.assert_called_with("POST", "rpc/share_location", body={"target": trip, "lat": 36.1, "lng": 128.3, "accuracy": 12})
        self.client.delete(f"/v1/trips/{trip}/location")
        db.call.assert_called_with("POST", "rpc/clear_location", body={"target": trip})
        self.client.get(f"/v1/trips/{trip}/locations")
        db.call.assert_called_with("POST", "rpc/member_locations", body={"target": trip})
        db.call.reset_mock()
        for body in [{}, {"lat": 91, "lng": 0}, {"lat": 0, "lng": 181}, {"lat": 0, "lng": 0, "user_id": "x"}, {"lat": "nan", "lng": 0}]:
            self.assertEqual(self.client.put(f"/v1/trips/{trip}/location", json=body).status_code, 422)
        db.call.assert_not_called()


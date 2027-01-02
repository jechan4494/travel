from unittest import TestCase
from unittest.mock import Mock
from fastapi.testclient import TestClient
from server.main import app, authenticated

TRIP = "00000000-0000-4000-8000-0000000000f1"


class Traveler(TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.db = Mock()
        self.db.call.return_value = {"ok": True}
        app.dependency_overrides[authenticated] = lambda: self.db
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)

    def rpc(self):
        return self.db.call.call_args.args[1], self.db.call.call_args.kwargs["body"]

    def test_private(self):
        app.dependency_overrides.clear()
        for path in ("/v1/me/traveler", "/v1/me/collection", "/v1/me/couple", "/v1/cities?q=a", f"/v1/trips/{TRIP}/expedition"):
            self.assertEqual(self.client.get(path).status_code, 401)
        self.assertEqual(self.client.post(f"/v1/trips/{TRIP}/expedition/finish", json={}).status_code, 401)

    def test_home(self):
        self.assertEqual(self.client.put("/v1/me/home", json={"city": 1835848}).status_code, 200)
        self.assertEqual(self.rpc(), ("rpc/set_home", {"p_city": 1835848}))
        for bad in ({}, {"city": "1"}, {"city": 0}, {"city": 1, "lat": 3}, {"city": 1, "user_id": TRIP}):
            self.assertEqual(self.client.put("/v1/me/home", json=bad).status_code, 422, bad)

    def test_expedition(self):
        self.client.get(f"/v1/trips/{TRIP}/expedition")
        self.assertEqual(self.rpc(), ("rpc/my_expedition", {"target": TRIP}))
        base = f"/v1/trips/{TRIP}/expedition"
        for path in ("start", "plan"):
            self.assertEqual(self.client.post(f"{base}/{path}").status_code, 200)
            self.assertEqual(self.rpc(), (f"rpc/expedition_{path}", {"target": TRIP}))
        self.assertEqual(self.client.post(f"{base}/met").status_code, 204)
        self.assertEqual(self.rpc(), ("rpc/expedition_meet", {"target": TRIP, "p_hidden": False}))
        self.client.post(f"{base}/met?hidden=true")
        self.assertTrue(self.rpc()[1]["p_hidden"])
        self.client.put(f"{base}/quests/local", json={"template": "local-cafe"})
        self.assertEqual(self.rpc(), ("rpc/expedition_swap", {"target": TRIP, "p_slot": "local", "p_template": "local-cafe"}))
        for slot, body in (("all", {"template": "local-cafe"}), ("local", {}), ("local", {"template": "a b"}), ("local", {"template": "local-cafe", "xp": 9})):
            self.assertEqual(self.client.put(f"{base}/quests/{slot}", json=body).status_code, 422, body)
        self.client.post(f"{base}/finish", json={})
        self.assertEqual(self.rpc(), ("rpc/expedition_finish", {"target": TRIP, "p_anyway": False}))
        # An amount cannot be sent along.
        self.assertEqual(self.client.post(f"{base}/finish", json={"xp": 9999}).status_code, 422)

    def test_seen(self):
        self.assertEqual(self.client.put("/v1/me/traveler/seen", json={"entry": 7}).status_code, 204)
        self.assertEqual(self.rpc(), ("rpc/traveler_saw", {"p_entry": 7}))
        self.assertEqual(self.client.put("/v1/me/traveler/seen", json={"entry": 0}).status_code, 422)

    def test_couple(self):
        self.client.get("/v1/me/couple")
        self.assertEqual(self.rpc()[0], "rpc/my_couple")
        self.assertEqual(self.client.put("/v1/me/couple/seen").status_code, 204)
        self.assertEqual(self.rpc()[0], "rpc/couple_saw")

    def test_couple_day(self):
        self.client.get("/v1/me/couple/day?on=2027-05-05")
        self.assertEqual(self.rpc(), ("rpc/couple_day", {"p_day": "2027-05-05"}))
        self.assertEqual(self.client.put("/v1/me/couple/day/seen?on=2027-05-05").status_code, 204)
        self.assertEqual(self.rpc(), ("rpc/couple_day_saw", {"p_day": "2027-05-05"}))
        self.assertEqual(self.client.get("/v1/me/couple/day?on=someday").status_code, 422)

    def test_collection(self):
        self.client.get("/v1/me/collection")
        self.assertEqual(self.rpc()[0], "rpc/collection")
        self.assertEqual(self.client.put("/v1/me/collection/seen").status_code, 204)
        self.assertEqual(self.rpc()[0], "rpc/collection_saw")
        for item in ("title-food", None):
            self.assertEqual(self.client.put("/v1/me/collection/style/title", json={"item": item}).status_code, 200)
            self.assertEqual(self.rpc(), ("rpc/collection_wear", {"p_slot": "title", "p_item": item}))
        for slot, body in (("level", {"item": None}), ("title", {}), ("title", {"item": "A b"}), ("title", {"item": None, "level": 50})):
            self.assertEqual(self.client.put(f"/v1/me/collection/style/{slot}", json=body).status_code, 422, body)

    def test_preview(self):
        q = "country=일본&city=오사카&start=2027-02-01&end=2027-02-03"
        self.assertEqual(self.client.get(f"/v1/expeditions/preview?{q}&relation=couple").status_code, 200)
        self.assertEqual(self.rpc()[1], {"p_country": "일본", "p_city": "오사카", "p_start": "2027-02-01",
                                         "p_end": "2027-02-03", "p_relation": "couple"})
        for bad in (q.replace("2027-02-01", "x"), q + "&relation=boss", "country=일본"):
            self.assertEqual(self.client.get(f"/v1/expeditions/preview?{bad}").status_code, 422)

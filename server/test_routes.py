from unittest import TestCase
from unittest.mock import Mock
from fastapi.testclient import TestClient
from server.main import app, authenticated


class Routes(TestCase):
    def setUp(self):
        self.client = TestClient(app)
        self.addCleanup(self.client.close)
        self.addCleanup(app.dependency_overrides.clear)

    def test_private(self):
        self.assertEqual(self.client.get("/health").status_code, 200)
        self.assertEqual(self.client.get("/v1/trips").status_code, 401)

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

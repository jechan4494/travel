import os
from unittest import TestCase
from unittest.mock import Mock, patch
from uuid import UUID

from server.gateway import Database, Failure
from server.places import search


class Services(TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {
            "SUPABASE_URL": "https://test.invalid",
            "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_test",
            "GOOGLE_PLACES_API_KEY": "test",
        }, clear=True)
        env.start()
        self.addCleanup(env.stop)
        self.trip = UUID(int=1)
        self.user = str(UUID(int=2))

    @patch("server.gateway.send")
    def test_invalid_token(self, send):
        with self.assertRaises(Failure) as failure:
            Database("invalid")
        self.assertEqual(failure.exception.status, 401)
        send.assert_not_called()

    @patch("server.gateway.send")
    def test_user_context_and_owner(self, send):
        send.side_effect = [{"id": self.user}, [{"id": str(self.trip)}]]
        db = Database("a.b.c")
        db.create({"owner_id": "other"})
        self.assertTrue(send.call_args_list[0].args[1].endswith("/auth/v1/user"))
        _, url, headers, data = send.call_args.args
        self.assertTrue(url.endswith("/rest/v1/trips"))
        self.assertEqual(headers["Authorization"], "Bearer a.b.c")
        self.assertEqual(data["owner_id"], self.user)

    @patch("server.gateway.send")
    def test_stale_revision(self, send):
        send.side_effect = [{"id": self.user}, [], []]
        db = Database("a.b.c")
        for body in ({"name": "x"}, None):
            with self.assertRaises(Failure) as failure:
                db.change(self.trip, 3, body)
            self.assertEqual(failure.exception.status, 409)
            self.assertIn("revision=eq.3", send.call_args.args[1])
            self.assertIn("owner_id=eq." + self.user, send.call_args.args[1])

    @patch("server.gateway.send")
    def test_save_requires_visible_trip(self, send):
        send.side_effect = [{"id": self.user}, []]
        db = Database("a.b.c")
        with self.assertRaises(Failure) as failure:
            db.save(self.trip, "test")
        self.assertEqual(failure.exception.status, 404)
        self.assertEqual(send.call_count, 2)

    @patch("server.places.send")
    def test_quota_and_missing_secret(self, send):
        db = Mock()
        db.call.return_value = False
        with self.assertRaises(Failure) as failure:
            search(db, {"text": "ab"})
        self.assertEqual(failure.exception.status, 429)
        del os.environ["GOOGLE_PLACES_API_KEY"]
        with self.assertRaises(Failure) as failure:
            search(db, {"text": "ab"})
        self.assertEqual(failure.exception.status, 503)
        send.assert_not_called()

    @patch("server.places.send")
    def test_nearby_and_detail(self, send):
        db = Mock()
        db.call.return_value = True
        send.return_value = {}
        center = {"latitude": 0, "longitude": 0}
        self.assertEqual(search(db, {"center": center, "category": "store"}), [])
        _, url, headers, body = send.call_args.args
        self.assertTrue(url.endswith(":searchNearby"))
        self.assertEqual(body["locationRestriction"]["circle"]["radius"], 1000)
        self.assertNotIn("Authorization", headers)
        search(db, {"id": "test"})
        self.assertEqual(send.call_args.args[0], "GET")
        self.assertNotIn("places.", send.call_args.args[2]["X-Goog-FieldMask"])

    @patch("server.places.send")
    def test_text_search_upstream_error(self, send):
        db = Mock()
        db.call.return_value = True
        send.side_effect = Failure(403)
        with self.assertRaises(Failure) as failure:
            search(db, {"text": "ab"})
        self.assertEqual(failure.exception.status, 502)
        self.assertTrue(send.call_args.args[1].endswith(":searchText"))

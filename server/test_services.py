import os
from unittest import TestCase
from unittest.mock import Mock, patch
from uuid import UUID

from server.gateway import Database, Failure
from server.places import search, usage
from server.places_quota import settings_for


class Services(TestCase):
    def setUp(self):
        env = patch.dict(os.environ, {
            "SUPABASE_URL": "https://test.invalid",
            "SUPABASE_PUBLISHABLE_KEY": "sb_publishable_test",
            "SUPABASE_SECRET_KEY": "sb_secret_server_test",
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
    def test_expired_and_forged_tokens_are_rejected_by_supabase_auth(self, send):
        # Syntax alone is not accepted as proof of identity; every token is
        # introspected by Supabase Auth before any data or Places call.
        send.side_effect = Failure(401)
        for token in ("expired.signature.token", "forged.signature.token"):
            with self.subTest(token=token), self.assertRaises(Failure) as failure:
                Database(token)
            self.assertEqual(failure.exception.status, 401)
        self.assertEqual(send.call_count, 2)
        self.assertTrue(all(call.args[1].endswith("/auth/v1/user") for call in send.call_args_list))

    @patch("server.gateway.send")
    def test_places_quota_uses_server_only_database_role(self, send):
        send.side_effect = [{"id": self.user}, {"allowed": True}]
        db = Database("a.b.c")
        self.assertTrue(db.reserve_places_call("photo", "place_details_photos", settings_for("place_details_photos")))
        _, url, headers, body = send.call_args.args
        self.assertTrue(url.endswith("/rest/v1/rpc/take_places_call"))
        self.assertEqual(headers["apikey"], "sb_secret_server_test")
        self.assertEqual(headers["Authorization"], "Bearer sb_secret_server_test")
        self.assertEqual(body["p_operation"], "photo")
        self.assertEqual(body["p_sku"], "place_details_photos")
        self.assertEqual(body["p_user_id"], self.user)
        self.assertEqual(body["p_user_daily_limit"], 100)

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
        db.reserve_places_call.return_value = {"allowed": False, "reason": "global_monthly_limit"}
        with self.assertRaises(Failure) as failure:
            search(db, {"text": "ab"})
        self.assertEqual(failure.exception.status, 429)
        self.assertEqual(db.reserve_places_call.call_args.args[:2], ("text_search", "text_search_pro"))
        del os.environ["GOOGLE_PLACES_API_KEY"]
        with self.assertRaises(Failure) as failure:
            search(db, {"text": "ab"})
        self.assertEqual(failure.exception.status, 503)
        send.assert_not_called()

    @patch("server.places.send")
    def test_nearby_and_detail(self, send):
        db = Mock()
        db.reserve_places_call.return_value = {"allowed": True}
        send.return_value = {}
        center = {"latitude": 0, "longitude": 0}
        self.assertEqual(search(db, {"center": center, "category": "store"}), [])
        _, url, headers, body = send.call_args.args
        self.assertTrue(url.endswith(":searchNearby"))
        self.assertEqual(body["locationRestriction"]["circle"]["radius"], 1000)
        self.assertEqual(db.reserve_places_call.call_args.args[:2], ("nearby_search", "nearby_search_pro"))
        self.assertNotIn("Authorization", headers)
        search(db, {"id": "test"})
        self.assertEqual(send.call_args.args[0], "GET")
        self.assertNotIn("places.", send.call_args.args[2]["X-Goog-FieldMask"])
        self.assertIn("rating", send.call_args.args[2]["X-Goog-FieldMask"])
        self.assertNotIn("reviews", send.call_args.args[2]["X-Goog-FieldMask"])
        self.assertEqual(db.reserve_places_call.call_args.args[:2], ("place_details", "place_details_enterprise"))

    @patch("server.places.send")
    def test_reviews_are_a_separate_on_demand_details_request(self, send):
        db = Mock()
        db.reserve_places_call.return_value = {"allowed": True}
        send.return_value = {"reviews": []}
        self.assertEqual(search(db, {"id": "test", "fields": "reviews"}), [{"reviews": []}])
        self.assertEqual(send.call_args.args[2]["X-Goog-FieldMask"], "id,reviews")
        self.assertEqual(db.reserve_places_call.call_args.args[:2],
                         ("place_details", "place_details_enterprise_atmosphere"))

    @patch("server.places.send")
    def test_failed_calls_are_reserved_and_photos_have_own_cap(self, send):
        db = Mock()
        db.reserve_places_call.return_value = {"allowed": True}
        send.side_effect = Failure(502)
        with self.assertRaises(Failure):
            search(db, {"input": "ab", "session": str(self.trip)})
        self.assertEqual(db.reserve_places_call.call_args.args[:2], ("autocomplete", "autocomplete_requests"))
        with self.assertRaises(Failure):
            from server.places import photo
            photo(db, "places/a/photos/b")
        self.assertEqual(db.reserve_places_call.call_args.args[:2], ("photo", "place_details_photos"))
        self.assertEqual(send.call_count, 2)

    @patch("server.places.send")
    def test_text_search_upstream_error(self, send):
        db = Mock()
        db.reserve_places_call.return_value = {"allowed": True}
        send.side_effect = Failure(403)
        with self.assertRaises(Failure) as failure:
            search(db, {"text": "ab"})
        self.assertEqual(failure.exception.status, 502)
        self.assertTrue(send.call_args.args[1].endswith(":searchText"))

    def test_usage_warnings_and_estimated_cost_are_calculated(self):
        db = Mock()
        db.places_usage.return_value = {"skus": {"text_search_pro": {"dailyUsed": 4, "monthlyUsed": 4500}}}
        self.assertEqual(usage(db)["skus"]["text_search_pro"]["warnings"], [70, 90])
        db.places_usage.return_value["skus"]["text_search_pro"]["monthlyUsed"] = 5000
        self.assertEqual(usage(db)["skus"]["text_search_pro"]["warnings"], [70, 90, 100])
        with patch.dict(os.environ, {"PLACES_SKU_TEXT_SEARCH_PRO_MONTHLY_LIMIT": "6000"}):
            db.places_usage.return_value["skus"]["text_search_pro"]["monthlyUsed"] = 5500
            entry = usage(db)["skus"]["text_search_pro"]
            self.assertEqual(entry["warnings"], [70, 90, 100])
            self.assertEqual(entry["estimatedMonthlyCostUsd"], 16.0)

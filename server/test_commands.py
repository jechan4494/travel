from unittest import TestCase
from unittest.mock import Mock, patch
from uuid import UUID
from server.commands import validate_action
from server.places import search, photo

A, B = (str(UUID(int=i)) for i in [1, 2])


class Commands(TestCase):
    def test_invalid_inputs(self):
        for action, data in [
            ("quest_status", {"id": A, "revision": True, "status": "COMPLETED"}),
            ("quest_status", {"id": A, "revision": 1, "status": "COMPLETED", "delta": 50}),
            ("visit", {"saved_id": A, "manual": "false"}),
            ("options", {"budget": -1}),
            ("options", {"radius": 501}),
            ("schedule", {"saved_id": A, "minutes": 5, "day": "2028-02-29", "starts": "25:10"}),
            ("photo", {"path": "../file.jpg", "cover": False}),
            ("reorder", {"before": [A, B], "ids": [A, A], "day": "2028-02-29"}),
            ("expense", {"amount": "1", "rate": "2", "currency": "KRW", "category": "A"}),
            ("expense", {"amount": "NaN", "rate": "1", "currency": "KRW", "category": "B"}),
            ("spot", {"name": "A", "category": "food", "lat": 91, "lng": 0}),
            ("spot", {"name": "A", "category": "bar", "lat": 1, "lng": 0}),
            ("spot", {"name": " ", "category": "food", "lat": 1, "lng": 0}),
            ("spot", {"name": "A", "category": "food", "lat": True, "lng": 0}),
            ("spot", {"name": "A", "category": "food", "lat": 1, "lng": 0, "osm_ref": "a b"}),
            ("spot", {"name": "A", "category": "food", "lat": 1, "lng": 0, "created_by": A}),
            ("record", {"kind": "food", "together": False, "rating": 6}),
            ("record", {"kind": "drink", "together": False}),
            ("record", {"kind": "food", "together": "yes"}),
            ("record", {"kind": "shop", "together": False, "amount": "10"}),
            ("record", {"kind": "shop", "together": False, "amount": "-1", "currency": "JPY"}),
            ("record", {"kind": "other", "together": False, "visited_at": "2026-12-17T10:00:00"}),
            ("record", {"kind": "other", "together": False, "visited_at": "2999-01-01T00:00:00+00:00"}),
            ("record", {"kind": "other", "together": False, "body": "x" * 2001}),
            ("record", {"kind": "other", "together": False, "quest_id": "nope"}),
            ("record_delete", {}),
            ("avatar", {"avatar": {"body": "red", "accent": "#FFFFFF", "hat": "cap"}}),
            ("avatar", {"avatar": {"body": "#FFFFFF", "accent": "#FFFFFF", "hat": "helmet"}}),
            ("avatar", {"avatar": {"body": "#FFFFFF", "accent": "#FFFFFF", "hat": "cap", "x": 1}}),
            ("place", {"id": A, "category": "bar"}),
        ]:
            with self.subTest(action=action), self.assertRaises(ValueError):
                validate_action(action, data)

    def test_valid_inputs(self):
        validate_action("quest_status", {"id": A, "revision": 1, "status": "COMPLETED"})
        validate_action("options", {"budget": 0, "radius": 100})
        validate_action("schedule", {"saved_id": A, "minutes": 60, "day": "2028-02-29", "starts": "09:00"})
        validate_action("reorder", {"before": [A, B], "ids": [B, A], "day": "2028-02-29"})
        validate_action("expense", {"amount": "1.55", "rate": "1300.5", "currency": "USD", "category": "A"})
        validate_action("spot", {"name": "도톤보리", "category": "sight", "lat": 34.6687, "lng": 135.5013,
                                 "osm_ref": "osm:N:4029007869"})
        validate_action("spot", {"name": "내가 고른 곳", "category": "other", "lat": 0, "lng": -1.5})
        validate_action("record", {"kind": "food", "together": True, "saved_id": A, "quest_id": B,
                                   "title": "라멘", "rating": 5, "amount": "980", "currency": "JPY",
                                   "body": "국물이 진했다", "manual": True,
                                   "visited_at": "2026-12-17T12:30:00+09:00"})
        validate_action("record", {"kind": "other", "together": False})
        validate_action("record_edit", {"id": A, "kind": "sight", "together": False, "rating": 3})
        validate_action("avatar", {"avatar": {"body": "#F6C1CC", "accent": "#7FB3D5", "hat": "ribbon"}})
        validate_action("photo", {"path": f"{A}/{B}/{A}.jpg", "cover": False, "experience_id": B})
        validate_action("place", {"id": A, "label": "단골", "category": "cafe"})

    @patch("server.places.authorize", return_value="mock")
    @patch("server.places.send")
    def test_autocomplete_and_photo(self, send, _):
        db = Mock()
        send.return_value = {"suggestions": [{"placePrediction": {"placeId": "x", "text": {"text": "ab"}}}]}
        self.assertEqual(search(db, {"input": "ab", "session": A}), [{"id": "x", "label": "ab"}])
        self.assertEqual(send.call_args.args[3]["sessionToken"], A)
        send.return_value = {"photoUri": "https://example.invalid/image"}
        self.assertEqual(photo(db, "places/a/photos/b"), {"uri": "https://example.invalid/image"})
        self.assertNotIn("mock", send.call_args.args[1])

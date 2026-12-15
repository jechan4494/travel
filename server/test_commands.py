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
        ]:
            with self.subTest(action=action), self.assertRaises(ValueError):
                validate_action(action, data)

    def test_valid_inputs(self):
        validate_action("quest_status", {"id": A, "revision": 1, "status": "COMPLETED"})
        validate_action("options", {"budget": 0, "radius": 100})
        validate_action("schedule", {"saved_id": A, "minutes": 60, "day": "2028-02-29", "starts": "09:00"})
        validate_action("reorder", {"before": [A, B], "ids": [B, A], "day": "2028-02-29"})
        validate_action("expense", {"amount": "1.55", "rate": "1300.5", "currency": "USD", "category": "A"})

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

import os
from unittest import TestCase
from unittest.mock import patch

from server.places_quota import POLICIES, policy_defaults, settings_for


class PlacesQuotaSettings(TestCase):
    def test_google_default_caps_and_base_rates(self):
        with patch.dict(os.environ, {}, clear=True):
            self.assertEqual(settings_for("text_search_pro").sku_free_limit, 5000)
            self.assertEqual(float(settings_for("text_search_pro").usd_per_1000), 32.0)
            self.assertEqual(settings_for("place_details_enterprise").sku_free_limit, 1000)
            self.assertEqual(settings_for("autocomplete_requests").user_daily_limit, 100)

    def test_environment_can_lower_service_and_sku_caps(self):
        with patch.dict(os.environ, {
            "PLACES_USER_DAILY_LIMIT": "7",
            "PLACES_GLOBAL_DAILY_LIMIT": "13",
            "PLACES_GLOBAL_MONTHLY_LIMIT": "41",
            "PLACES_SKU_TEXT_SEARCH_PRO_FREE_LIMIT": "9",
            "PLACES_SKU_TEXT_SEARCH_PRO_MONTHLY_LIMIT": "8",
            "PLACES_SKU_TEXT_SEARCH_PRO_USD_PER_1000": "12.5",
        }, clear=True):
            settings = settings_for("text_search_pro")
            self.assertEqual((settings.user_daily_limit, settings.global_daily_limit,
                              settings.global_monthly_limit), (7, 13, 41))
            self.assertEqual((settings.sku_free_limit, settings.sku_monthly_limit), (9, 8))
            self.assertEqual(float(settings.usd_per_1000), 12.5)

    def test_invalid_and_unknown_configuration_fails_closed(self):
        with patch.dict(os.environ, {"PLACES_GLOBAL_DAILY_LIMIT": "0"}, clear=True):
            with self.assertRaises(ValueError):
                settings_for("text_search_pro")
        with self.assertRaises(ValueError):
            settings_for("unknown_sku")

    def test_catalog_is_allowlisted(self):
        self.assertEqual(set(policy_defaults()), set(POLICIES))
        self.assertEqual(len(POLICIES), 6)

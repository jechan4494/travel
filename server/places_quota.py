"""Server-side Places quota and current global pricing defaults.

Google pricing changes. Operators can override free caps and unit rates with
environment variables; amounts returned by this module are estimates only.
"""
from dataclasses import asdict, dataclass
from decimal import Decimal, InvalidOperation
import os
import re


@dataclass(frozen=True)
class SkuPolicy:
    sku: str
    operation: str
    free_limit: int
    usd_per_1000: Decimal


POLICIES = {
    "autocomplete_requests": SkuPolicy("autocomplete_requests", "autocomplete", 10_000, Decimal("2.83")),
    "text_search_pro": SkuPolicy("text_search_pro", "text_search", 5_000, Decimal("32.00")),
    "nearby_search_pro": SkuPolicy("nearby_search_pro", "nearby_search", 5_000, Decimal("32.00")),
    "place_details_enterprise": SkuPolicy("place_details_enterprise", "place_details", 1_000, Decimal("20.00")),
    "place_details_enterprise_atmosphere": SkuPolicy(
        "place_details_enterprise_atmosphere", "place_details", 1_000, Decimal("25.00")
    ),
    "place_details_photos": SkuPolicy("place_details_photos", "photo", 1_000, Decimal("7.00")),
}

_SKU_ENV = re.compile(r"[^A-Z0-9]+")


def _integer(name: str, default: int, minimum: int, maximum: int) -> int:
    value = os.getenv(name)
    try:
        parsed = default if value is None or not value.strip() else int(value)
    except ValueError:
        raise ValueError(f"{name} must be an integer") from None
    if not minimum <= parsed <= maximum:
        raise ValueError(f"{name} must be between {minimum} and {maximum}")
    return parsed


def _decimal(name: str, default: Decimal) -> Decimal:
    value = os.getenv(name)
    try:
        parsed = default if value is None or not value.strip() else Decimal(value)
    except InvalidOperation:
        raise ValueError(f"{name} must be a decimal") from None
    if not parsed.is_finite() or parsed < 0 or parsed > 10_000:
        raise ValueError(f"{name} must be between 0 and 10000")
    return parsed


@dataclass(frozen=True)
class QuotaSettings:
    user_daily_limit: int
    global_daily_limit: int
    global_monthly_limit: int
    sku_free_limit: int
    sku_monthly_limit: int
    usd_per_1000: Decimal

    def rpc_payload(self, operation: str, sku: str, user_id: str) -> dict:
        return {
            "p_operation": operation,
            "p_sku": sku,
            "p_user_id": user_id,
            "p_user_daily_limit": self.user_daily_limit,
            "p_global_daily_limit": self.global_daily_limit,
            "p_global_monthly_limit": self.global_monthly_limit,
            "p_sku_free_limit": self.sku_free_limit,
            "p_sku_monthly_limit": self.sku_monthly_limit,
            "p_usd_per_1000": float(self.usd_per_1000),
        }

    def usage_json(self) -> dict:
        return {
            "freeLimit": self.sku_free_limit,
            "monthlyLimit": self.sku_monthly_limit,
            "usdPer1000": float(self.usd_per_1000),
        }


def settings_for(sku: str) -> QuotaSettings:
    try:
        policy = POLICIES[sku]
    except KeyError:
        raise ValueError("unknown Places SKU") from None
    prefix = "PLACES_SKU_" + _SKU_ENV.sub("_", sku.upper())
    free_limit = _integer(prefix + "_FREE_LIMIT", policy.free_limit, 1, 10_000_000)
    monthly_limit = _integer(prefix + "_MONTHLY_LIMIT", free_limit, 1, 10_000_000)
    return QuotaSettings(
        user_daily_limit=_integer("PLACES_USER_DAILY_LIMIT", 100, 1, 100_000),
        global_daily_limit=_integer("PLACES_GLOBAL_DAILY_LIMIT", 500, 1, 1_000_000),
        global_monthly_limit=_integer("PLACES_GLOBAL_MONTHLY_LIMIT", 12_000, 1, 10_000_000),
        sku_free_limit=free_limit,
        sku_monthly_limit=monthly_limit,
        usd_per_1000=_decimal(prefix + "_USD_PER_1000", policy.usd_per_1000),
    )


def policy_defaults() -> dict[str, dict]:
    return {sku: {"operation": p.operation, **QuotaSettings(
        100, 500, 12_000, p.free_limit, p.free_limit, p.usd_per_1000
    ).usage_json()} for sku, p in POLICIES.items()}

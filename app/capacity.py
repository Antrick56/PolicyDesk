"""Back-of-the-envelope estimates. Every input is an assumption: write it down."""

import math
from dataclasses import dataclass


@dataclass(frozen=True)
class Load:
    users: int = 10_000
    daily_active_share: float = 0.20
    questions_per_active_user: float = 5
    peak_hour_share: float = 0.15
    burst_factor: float = 5
    input_tokens: int = 3_000
    output_tokens: int = 500
    model_seconds: float = 2.0
    cache_hit_share: float = 0.0
    price_input_per_million: float = 0.30
    price_output_per_million: float = 2.50


def _validate_load(load: Load) -> None:
    if load.users <= 0:
        raise ValueError("users must be positive")
    if not math.isfinite(load.daily_active_share) or not 0 <= load.daily_active_share <= 1:
        raise ValueError("daily_active_share must be between 0 and 1")
    if not math.isfinite(load.questions_per_active_user) or load.questions_per_active_user < 0:
        raise ValueError("questions_per_active_user must be non-negative")
    if not math.isfinite(load.peak_hour_share) or not 0 <= load.peak_hour_share <= 1:
        raise ValueError("peak_hour_share must be between 0 and 1")
    if not math.isfinite(load.burst_factor) or load.burst_factor < 0:
        raise ValueError("burst_factor must be non-negative")
    if load.input_tokens < 0 or load.output_tokens < 0:
        raise ValueError("token counts must be non-negative")
    if not math.isfinite(load.model_seconds) or load.model_seconds < 0:
        raise ValueError("model_seconds must be non-negative")
    if not math.isfinite(load.cache_hit_share) or not 0 <= load.cache_hit_share <= 1:
        raise ValueError("cache_hit_share must be between 0 and 1")
    if (
        not math.isfinite(load.price_input_per_million)
        or load.price_input_per_million < 0
        or not math.isfinite(load.price_output_per_million)
        or load.price_output_per_million < 0
    ):
        raise ValueError("token prices must be non-negative")


def estimate(load: Load) -> dict[str, float]:
    """Estimate request rates, model concurrency, token volume, and model cost."""
    _validate_load(load)
    # Daily question volume = total users * active share * questions per active user.
    questions = load.users * load.daily_active_share * load.questions_per_active_user
    # Peak hour rate converts daily volume concentrated in the busiest hour (3,600 s).
    peak = questions * load.peak_hour_share / 3600
    # Burst rate scales peak-hour rate to account for short traffic spikes.
    burst = peak * load.burst_factor
    # Cache hits bypass the LLM, so only (1 - cache_hit_share) of requests invoke the model.
    calls = questions * (1 - load.cache_hit_share)
    input_tokens, output_tokens = calls * load.input_tokens, calls * load.output_tokens
    # Token prices are quoted per 1,000,000 tokens; monthly cost uses a 30-day month.
    cost_day = (
        input_tokens * load.price_input_per_million
        + output_tokens * load.price_output_per_million
    ) / 1_000_000
    return {
        "questions_per_day": questions,
        "average_per_second": questions / 86_400,
        "peak_per_second": peak,
        "burst_per_second": burst,
        # Little's Law (L = lambda * W): concurrent model calls in flight equal the
        # cache-miss burst arrival rate (burst * (1 - cache_hit_share)) times average
        # model service duration (model_seconds).
        "model_calls_in_flight": burst * (1 - load.cache_hit_share) * load.model_seconds,
        "input_tokens_per_day": input_tokens,
        "output_tokens_per_day": output_tokens,
        "model_cost_per_day": cost_day,
        "model_cost_per_month": cost_day * 30,
    }


def price_per_user(
    model_month: float, fixed_month: float, users: int, gross_margin: float
) -> dict[str, float]:
    """The monthly price per user that gives the wanted gross margin."""
    if users <= 0 or not math.isfinite(gross_margin) or not 0 <= gross_margin < 1:
        raise ValueError("users must be positive and margin between 0 and 1")
    if (
        not math.isfinite(model_month)
        or not math.isfinite(fixed_month)
        or model_month < 0
        or fixed_month < 0
    ):
        raise ValueError("monthly costs must be finite and non-negative")
    # Cost per user spreads total monthly variable (model) + fixed operating costs across users.
    cost = (model_month + fixed_month) / users
    # Price = cost / (1 - gross_margin) so that (price - cost) / price == gross_margin.
    return {"cost_per_user": cost, "price_per_user": cost / (1 - gross_margin)}

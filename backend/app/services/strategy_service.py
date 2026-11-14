from typing import List, Dict, Any, Optional
from fastapi import HTTPException, status
from ..models.strategy_model import StrategyPresetCreate, StrategyPresetUpdate, StrategyPresetResponse
from ..repositories import strategy_repository as repo

# Legacy built-in indicator presets (ids like ema20/sma50). They have no entry/exit rules and are kept
# only for API backward compatibility; the UI shows the rule-based strategies from the frontend library instead.
BUILTIN_TEMPLATES: List[Dict[str, Any]] = [
    {
        "id": "tpl_swing_trader",
        "name": "Swing Trader Pro",
        "description": "Multi-day trend following with momentum confirmation via EMA 20/50, RSI (14), and MACD histogram.",
        "timeframe": "1d",
        "is_default": False,
        "is_shared": True,
        "indicators": [
            {"id": "ema20", "name": "EMA 20", "params": {"period": 20, "color": "#10b981"}},
            {"id": "sma50", "name": "SMA 50", "params": {"period": 50, "color": "#f59e0b"}},
            {"id": "rsi", "name": "RSI (14)", "params": {"period": 14, "overbought": 70, "oversold": 30}},
            {"id": "macd", "name": "MACD (12, 26, 9)", "params": {"fast": 12, "slow": 26, "signal": 9}}
        ]
    },
    {
        "id": "tpl_scalper",
        "name": "Intraday Scalper",
        "description": "Fast-paced execution setup using 9 EMA, VWAP anchoring, ATR volatility envelope, and fast RSI.",
        "timeframe": "5m",
        "is_default": False,
        "is_shared": True,
        "indicators": [
            {"id": "ema9", "name": "EMA 9", "params": {"period": 9, "color": "#38bdf8"}},
            {"id": "vwap", "name": "VWAP", "params": {"anchor": "Session"}},
            {"id": "atr", "name": "ATR (14)", "params": {"period": 14}},
            {"id": "rsi", "name": "RSI (9)", "params": {"period": 9, "overbought": 75, "oversold": 25}}
        ]
    },
    {
        "id": "tpl_trend_follower",
        "name": "Trend Follower & Breakout",
        "description": "Macro institutional positioning using 200-day moving average, Supertrend bands, and ADX directional trend strength.",
        "timeframe": "1wk",
        "is_default": False,
        "is_shared": True,
        "indicators": [
            {"id": "sma200", "name": "SMA 200", "params": {"period": 200, "color": "#ef4444"}},
            {"id": "supertrend", "name": "Supertrend", "params": {"period": 10, "multiplier": 3.0}},
            {"id": "adx", "name": "ADX Trend Strength", "params": {"period": 14, "threshold": 25}}
        ]
    },
    {
        "id": "tpl_options_buyer",
        "name": "Options Volatility Trader",
        "description": "Volatility squeeze and range expansion detection using Bollinger Bands, Stochastic RSI, and Keltner Channels.",
        "timeframe": "1d",
        "is_default": False,
        "is_shared": True,
        "indicators": [
            {"id": "bollinger", "name": "Bollinger Bands", "params": {"period": 20, "std_dev": 2.0}},
            {"id": "keltner", "name": "Keltner Channels", "params": {"period": 20, "multiplier": 2.0}},
            {"id": "stoch_rsi", "name": "Stochastic RSI", "params": {"period": 14, "smoothK": 3, "smoothD": 3}}
        ]
    },
    {
        "id": "tpl_momentum_master",
        "name": "Momentum Master",
        "description": "High-velocity momentum trading with dual EMAs (9 & 21), On-Balance Volume (OBV), and MACD crossover.",
        "timeframe": "15m",
        "is_default": False,
        "is_shared": True,
        "indicators": [
            {"id": "ema9", "name": "EMA 9", "params": {"period": 9, "color": "#10b981"}},
            {"id": "ema21", "name": "EMA 21", "params": {"period": 21, "color": "#f59e0b"}},
            {"id": "obv", "name": "On-Balance Volume", "params": {}},
            {"id": "macd", "name": "MACD", "params": {"fast": 12, "slow": 26, "signal": 9}}
        ]
    },
    {
        "id": "tpl_mean_reversion",
        "name": "Mean Reversion / Channel Bounce",
        "description": "Statistical arbitrage and counter-trend reversal using Donchian channels, CCI oscillator, and Williams %R.",
        "timeframe": "1d",
        "is_default": False,
        "is_shared": True,
        "indicators": [
            {"id": "donchian", "name": "Donchian Channels", "params": {"period": 20}},
            {"id": "cci", "name": "Commodity Channel Index", "params": {"period": 20}},
            {"id": "williams_r", "name": "Williams %R", "params": {"period": 14}}
        ]
    }
]


def get_templates() -> List[Dict[str, Any]]:
    """Return all public built-in strategy presets."""
    return BUILTIN_TEMPLATES


def list_user_presets(user_id: str) -> List[StrategyPresetResponse]:
    """List all presets for a user, prepending built-in templates."""
    user_presets = repo.get_presets_by_user(user_id)
    return [StrategyPresetResponse(**p) for p in user_presets]


def create_user_preset(user_id: str, data: StrategyPresetCreate) -> StrategyPresetResponse:
    """Create a new strategy preset."""
    created = repo.create_preset(user_id, data.model_dump())
    return StrategyPresetResponse(**created)


def get_user_preset(preset_id: str, user_id: str) -> StrategyPresetResponse:
    """Get preset details by ID (checking built-in templates first)."""
    for tpl in BUILTIN_TEMPLATES:
        if tpl["id"] == preset_id:
            return StrategyPresetResponse(
                id=tpl["id"],
                user_id="system",
                name=tpl["name"],
                description=tpl.get("description"),
                indicators=tpl.get("indicators", []),
                timeframe=tpl.get("timeframe", "1d"),
                is_default=False,
                is_shared=True
            )

    preset = repo.get_preset_by_id(preset_id, user_id)
    if not preset:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Strategy preset not found."
        )
    return StrategyPresetResponse(**preset)


def update_user_preset(preset_id: str, user_id: str, data: StrategyPresetUpdate) -> StrategyPresetResponse:
    """Update user's existing strategy preset."""
    if preset_id.startswith("tpl_"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Built-in templates cannot be modified directly. Please duplicate to save a custom copy."
        )

    updated = repo.update_preset(preset_id, user_id, data.model_dump(exclude_unset=True))
    if not updated:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Strategy preset not found or permission denied."
        )
    return StrategyPresetResponse(**updated)


def delete_user_preset(preset_id: str, user_id: str) -> Dict[str, Any]:
    """Delete strategy preset."""
    if preset_id.startswith("tpl_"):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Built-in templates cannot be deleted."
        )

    deleted = repo.delete_preset(preset_id, user_id)
    if not deleted:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Strategy preset not found or permission denied."
        )
    return {"status": "success", "message": "Strategy preset deleted successfully."}

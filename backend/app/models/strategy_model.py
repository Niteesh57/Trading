import json
from pydantic import BaseModel, Field, field_validator
from typing import Optional, List, Dict, Any

# Upper bound for the serialized `rules` JSON stored with a preset.
MAX_RULES_BYTES = 20 * 1024


def validate_rules(value: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    """Lightweight shape check. The full validation (operators, aliases, params) lives in the
    frontend (lib/strategies/rules.js validateStrategy); here we only protect storage."""
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("rules must be an object")
    for key in ("entry", "exit"):
        if not isinstance(value.get(key), dict) or not value[key]:
            raise ValueError(f"rules.{key} must be a non-empty object")
    size = len(json.dumps(value, separators=(",", ":")).encode("utf-8"))
    if size > MAX_RULES_BYTES:
        raise ValueError(f"rules is too large ({size} bytes, limit {MAX_RULES_BYTES})")
    return value


class StrategyPresetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Name of the strategy preset")
    description: Optional[str] = Field(None, max_length=500, description="Strategy description or trade rules")
    indicators: List[Dict[str, Any]] = Field(default_factory=list, description="List of configured indicators e.g. [{id, params}]")
    timeframe: str = Field(default="1d", description="Default chart timeframe e.g. 1d, 5m, 1h")
    rules: Optional[Dict[str, Any]] = Field(
        None,
        description="Optional executable rules: {entry, exit, stop?, indicators (with aliases), defaults?, supports?}. "
                    "Presets without rules are plain indicator presets.",
    )
    is_default: bool = Field(default=False, description="Whether this is the user's primary default preset")
    is_shared: bool = Field(default=False, description="Whether this strategy is publicly viewable by other traders")

    _check_rules = field_validator("rules")(validate_rules)


class StrategyPresetUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    indicators: Optional[List[Dict[str, Any]]] = None
    timeframe: Optional[str] = None
    rules: Optional[Dict[str, Any]] = None
    is_default: Optional[bool] = None
    is_shared: Optional[bool] = None

    _check_rules = field_validator("rules")(validate_rules)


class StrategyPresetResponse(BaseModel):
    id: str
    user_id: str
    name: str
    description: Optional[str] = None
    indicators: List[Dict[str, Any]] = Field(default_factory=list)
    timeframe: str = "1d"
    rules: Optional[Dict[str, Any]] = None
    is_default: bool = False
    is_shared: bool = False
    created_at: Optional[str] = None
    updated_at: Optional[str] = None


class IndicatorSettingItem(BaseModel):
    indicator_id: str
    params: Dict[str, Any] = Field(default_factory=dict)
    is_active: bool = True


class IndicatorSettingsBulkUpdate(BaseModel):
    settings: List[IndicatorSettingItem]

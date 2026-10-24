from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any

class StrategyPresetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100, description="Name of the strategy preset")
    description: Optional[str] = Field(None, max_length=500, description="Strategy description or trade rules")
    indicators: List[Dict[str, Any]] = Field(default_factory=list, description="List of configured indicators e.g. [{id, params}]")
    timeframe: str = Field(default="1d", description="Default chart timeframe e.g. 1d, 5m, 1h")
    is_default: bool = Field(default=False, description="Whether this is the user's primary default preset")
    is_shared: bool = Field(default=False, description="Whether this strategy is publicly viewable by other traders")


class StrategyPresetUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=1, max_length=100)
    description: Optional[str] = None
    indicators: Optional[List[Dict[str, Any]]] = None
    timeframe: Optional[str] = None
    is_default: Optional[bool] = None
    is_shared: Optional[bool] = None


class StrategyPresetResponse(BaseModel):
    id: str
    user_id: str
    name: str
    description: Optional[str] = None
    indicators: List[Dict[str, Any]] = Field(default_factory=list)
    timeframe: str = "1d"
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

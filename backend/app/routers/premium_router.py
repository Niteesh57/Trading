"""Premium strategies API: strategy catalogue, analysis, win ratio and comparison. Plan checked on every request."""
from __future__ import annotations

from typing import Any, Dict, List, Optional

from fastapi import APIRouter, Depends, HTTPException, status
from pydantic import BaseModel, Field

from ..core.security import get_current_user
from ..db.database import query_one
from ..premium import registry, service, strategy_fit
from ..premium.registry import SettingsError

router = APIRouter(prefix="/api/premium", tags=["Premium Strategies"])

ADMIN_EMAIL = "admin517@gmail.com"


def plan_of(user_id: str) -> Dict[str, Any]:
    """Current plan straight from the database, so an admin's change applies at once (the JWT can be a day old)."""
    row = query_one("SELECT email, role, plan, is_active FROM users WHERE id = :id", {"id": user_id})
    if not row:
        raise HTTPException(status.HTTP_401_UNAUTHORIZED, "User account not found.")
    if not int(row.get("is_active", 1) or 0):
        raise HTTPException(status.HTTP_403_FORBIDDEN, "This account is disabled.")
    admin = row.get("role") == "admin" or row.get("email") == ADMIN_EMAIL
    plan = "premium" if admin else (row.get("plan") or "free")
    return {"plan": plan, "premium": plan == "premium", "admin": admin}


def require_premium(current_user: Dict[str, Any] = Depends(get_current_user)) -> Dict[str, Any]:
    info = plan_of(current_user["id"])
    if not info["premium"]:
        raise HTTPException(status.HTTP_403_FORBIDDEN, "Premium strategies are available on the premium plan. Ask an administrator to upgrade your account.")
    return {**current_user, **info}


class AnalyzeRequest(BaseModel):
    strategy: str = Field(..., description="p1, p2 or p3")
    symbol: str = Field(..., min_length=1, max_length=15)
    interval: str = Field("1d", description="1h, 4h, 1d or 1wk")
    period: str = Field("1y", description="Visible range: 1mo, 3mo, 6mo, 1y, 2y, 5y, max")
    settings: Optional[Dict[str, Any]] = None


class WinRatioRequest(BaseModel):
    strategy: str
    symbol: str = Field(..., min_length=1, max_length=15)
    interval: str = "1d"
    settings: Optional[Dict[str, Any]] = None


class CompareRequest(BaseModel):
    symbol: str = Field(..., min_length=1, max_length=15)
    interval: str = "1d"
    strategies: Optional[List[str]] = None


def _guard(fn, *args):
    try:
        return fn(*args)
    except SettingsError as e:
        raise HTTPException(status.HTTP_422_UNPROCESSABLE_ENTITY, str(e))
    except ValueError as e:
        raise HTTPException(status.HTTP_400_BAD_REQUEST, str(e))
    except service.SourceUnavailable as e:
        raise HTTPException(status.HTTP_503_SERVICE_UNAVAILABLE, str(e), headers={"Retry-After": "30"})
    except service.DataError as e:
        raise HTTPException(status.HTTP_404_NOT_FOUND, str(e))
    except service.Busy as e:
        raise HTTPException(status.HTTP_429_TOO_MANY_REQUESTS, str(e), headers={"Retry-After": "5"})


@router.get("/access")
def access(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Whether the signed-in user has the premium plan (used to show or lock the premium section)."""
    return plan_of(current_user["id"])


@router.get("/strategies")
def list_strategies(current_user: Dict[str, Any] = Depends(get_current_user)):
    """Catalogue with settings schema, defaults and per-interval support. Visible to all users; running needs premium."""
    info = plan_of(current_user["id"])
    strategies = [registry.describe(s) for s in registry.STRATEGIES]
    study = None
    if info["premium"]:
        evidence = strategy_fit.read_evidence()
        matches = evidence["rows"]
        if matches:
            study = {key: evidence[key] for key in ("start", "minimum_trades")}
        for strategy in strategies:
            public = {field["key"] for field in strategy["settings"]}
            strategy["fits"] = [
                {**row, "settings": {k: v for k, v in row["settings"].items() if k in public}}
                for row in matches.get(strategy["id"], [])
            ]
        if matches.get(strategy_fit.MOMENTUM):
            strategies.append({
                "id": strategy_fit.MOMENTUM, "name": "Six-month relative strength",
                "summary": "Rank the study universe each month by six-month return. The top 30% enter at the next open and hold for six months.",
                "research_chart": True, "needs_volume": False, "lessons": [],
                "timeframes": [{"id": "1d", "supported": True, "note": "Daily candles, monthly ranking, six-month hold."}],
                "fits": matches[strategy_fit.MOMENTUM],
            })
    return {"premium": info["premium"], "strategies": strategies, "fit_study": study}


@router.get("/relative-strength/{symbol}")
def relative_strength_chart(symbol: str, _user: Dict[str, Any] = Depends(require_premium)):
    return _guard(strategy_fit.momentum_chart, symbol)


@router.get("/strategies/{strategy_id}")
def get_strategy(strategy_id: str, current_user: Dict[str, Any] = Depends(get_current_user)):
    if strategy_id not in registry.STRATEGIES:
        raise HTTPException(status.HTTP_404_NOT_FOUND, "Unknown strategy.")
    return registry.describe(strategy_id)


@router.post("/analyze")
def analyze(req: AnalyzeRequest, _user: Dict[str, Any] = Depends(require_premium)):
    """Zones, trades, structure, indicator series and volume profile for the premium chart."""
    return _guard(service.analyze, req.strategy, req.symbol, req.interval, req.period, req.settings)


@router.post("/win-ratio")
def win_ratio(req: WinRatioRequest, _user: Dict[str, Any] = Depends(require_premium)):
    """'Know the win ratio': what this strategy would have done on this symbol, with sample size and confidence."""
    return _guard(service.win_ratio, req.strategy, req.symbol, req.interval, req.settings)


@router.post("/compare")
def compare(req: CompareRequest, _user: Dict[str, Any] = Depends(require_premium)):
    """Headline win-ratio numbers for each premium strategy on one symbol."""
    return _guard(service.compare, req.symbol, req.interval, req.strategies)

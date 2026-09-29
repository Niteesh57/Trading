import logging
from fastapi import APIRouter, HTTPException, Body
from typing import Dict, Any, Optional
from pydantic import BaseModel
from .options_agent import options_agent

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api/agent", tags=["Gemini Options Intelligence Agent"])


class OptionAnalysisRequest(BaseModel):
    symbol: str
    contract: Dict[str, Any]
    currentPrice: Optional[float] = 100.0


@router.post("/analyze-option")
def analyze_option_endpoint(payload: OptionAnalysisRequest):
    """
    Evaluates a specific Call or Put option contract using Gemini GenAI
    combined with real-time news, company profile, and quantitative Greeks.
    Returns:
    - verdict (BUY / SPECULATIVE BUY / HOLD / AVOID)
    - risk_level & risk_score
    - company_overview
    - green_areas (Bullish Catalysts / Edge)
    - red_areas (Risks / Warnings / Theta decay)
    - capital_plan (can_buy, max_risk_amount, target_profit, stop_loss_plan)
    """
    try:
        symbol = (payload.symbol or "STOCK").upper()
        contract = payload.contract or {}
        current_price = payload.currentPrice or 100.0

        analysis = options_agent.analyze_option_contract(
            symbol=symbol,
            contract=contract,
            current_price=current_price
        )
        return analysis
    except Exception as e:
        logger.exception(f"Options Agent analysis encountered an issue for {payload.symbol}: {e}")
        return options_agent._generate_emergency_fallback(
            symbol=payload.symbol or "STOCK",
            contract=payload.contract or {},
            current_price=payload.currentPrice or 100.0
        )

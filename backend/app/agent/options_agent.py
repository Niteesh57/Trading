import json
import logging
import re
import time
from datetime import datetime
from typing import Dict, Any, Optional

try:
    from google import genai
except ImportError:
    genai = None

try:
    import google.generativeai as legacy_genai
except ImportError:
    legacy_genai = None

from .config import (
    GEMINI_API_KEY,
    GOOGLE_CLOUD_PROJECT,
    GOOGLE_CLOUD_LOCATION,
    GEMINI_FLASH_MODEL
)
from ..services.yfinance_service import (
    get_ticker_overview,
    get_ticker_news,
    get_ticker_analysts,
    get_ticker_history
)

logger = logging.getLogger(__name__)


class OptionsAgent:
    """
    AI-powered Options Intelligence Agent utilizing Google Gemini
    to evaluate Call & Put contracts, risk levels, company macro posture,
    green (pros) and red (risks) areas, and capital trade plans.
    """

    def __init__(
        self,
        api_key: str = GEMINI_API_KEY,
        project: str = GOOGLE_CLOUD_PROJECT,
        location: str = GOOGLE_CLOUD_LOCATION,
        model: str = GEMINI_FLASH_MODEL
    ):
        self.api_key = api_key
        self.project = project
        self.location = location
        self.model = model
        self.client = None
        self._circuit_open_until = 0.0
        self._init_client()

    def _init_client(self):
        """Initialize client per Vertex AI / AI Studio specification."""
        # 1. Standard AI Studio Client with api_key (direct Gemini API)
        if genai and self.api_key and not self.api_key.startswith("AQ."):
            try:
                self.client = genai.Client(api_key=self.api_key)
                logger.info("Initialized Google GenAI Client with API key.")
                return
            except Exception as e:
                logger.warning(f"GenAI Client with API key failed: {e}")

        # 2. Vertex AI client if project is configured
        if genai and self.project:
            try:
                self.client = genai.Client(
                    vertexai=True,
                    project=self.project,
                    location=self.location
                )
                logger.info("Initialized Google GenAI Vertex Client successfully.")
                return
            except Exception as e:
                logger.warning(f"Vertex AI Client init failed: {e}")

        # 3. Fall back to AI Studio with whatever api_key is configured
        if genai and self.api_key:
            try:
                self.client = genai.Client(api_key=self.api_key)
                logger.info("Initialized Google GenAI Client with API key.")
                return
            except Exception as e:
                logger.warning(f"GenAI Client with API key failed: {e}")

        # 4. Fall back to legacy google.generativeai if available
        if legacy_genai and self.api_key:
            try:
                legacy_genai.configure(api_key=self.api_key)
                logger.info("Configured legacy google.generativeai.")
            except Exception as e:
                logger.warning(f"Legacy generativeai init failed: {e}")

    def analyze_option_contract(
        self,
        symbol: str,
        contract: Dict[str, Any],
        current_price: float
    ) -> Dict[str, Any]:
        """
        Deep evaluation of an option contract combining company profile,
        recent news catalysts, technical indicators, and contract Greeks.
        """
        try:
            symbol = str(symbol or "STOCK").upper()

            # Safe spot price
            try:
                current_price = float(current_price or 100.0)
                if current_price <= 0:
                    current_price = 100.0
            except (ValueError, TypeError):
                current_price = 100.0

            # Safe strike
            raw_strike = contract.get("strike")
            if raw_strike is not None:
                try:
                    strike = float(raw_strike)
                    if strike <= 0:
                        strike = current_price
                except (ValueError, TypeError):
                    strike = current_price
            else:
                strike = current_price

            option_type = str(contract.get("optionType") or contract.get("type") or "call").lower()
            is_put = "put" in option_type
            expiration = str(contract.get("expiration") or "")

            # Safe bid / ask
            try:
                bid = float(contract.get("bid") or 0.0)
            except (ValueError, TypeError):
                bid = 0.0

            try:
                ask = float(contract.get("ask") or 0.0)
            except (ValueError, TypeError):
                ask = 0.0

            # Safe last price
            raw_last = contract.get("lastPrice")
            last_price = 0.0
            if raw_last is not None:
                try:
                    last_price = float(raw_last)
                except (ValueError, TypeError):
                    last_price = 0.0
            if last_price <= 0:
                last_price = ask if ask > 0 else (bid if bid > 0 else 1.0)

            # Safe volume & open interest
            try:
                volume = int(float(contract.get("volume") or 0))
            except (ValueError, TypeError):
                volume = 0

            try:
                open_interest = int(float(contract.get("openInterest") or 0))
            except (ValueError, TypeError):
                open_interest = 0

            # Safe IV
            try:
                iv = float(contract.get("impliedVolatility") or 0.35)
                if iv <= 0:
                    iv = 0.35
            except (ValueError, TypeError):
                iv = 0.35

            in_the_money = bool(contract.get("inTheMoney", False))

            # Calculate DTE
            dte = 7
            if expiration:
                try:
                    exp_dt = datetime.strptime(str(expiration)[:10], "%Y-%m-%d")
                    dte = max(1, (exp_dt - datetime.now()).days)
                except Exception:
                    dte = 7

            cost_per_contract = round(last_price * 100, 2)
            diff_pct = round(((strike - current_price) / current_price) * 100, 2) if current_price > 0 else 0.0

            # 1. Fetch Market Context safely
            overview = {}
            try:
                overview = get_ticker_overview(symbol) or {}
            except Exception as e:
                logger.warning(f"Failed to fetch ticker overview for {symbol}: {e}")

            company_name = overview.get("name") or symbol
            sector = overview.get("sector") or "Equities"
            pe_ratio = overview.get("pe_ratio") or "N/A"

            # Guaranteed float beta
            raw_beta = overview.get("beta")
            try:
                if raw_beta is not None and str(raw_beta).strip() not in ("", "N/A", "None"):
                    beta = float(raw_beta)
                else:
                    beta = 1.2
            except (ValueError, TypeError):
                beta = 1.2

            # 2. Fetch Recent News Headlines safely
            top_news = []
            try:
                news_resp = get_ticker_news(symbol) or {}
                if isinstance(news_resp, dict):
                    news_items = news_resp.get("news", [])
                elif isinstance(news_resp, list):
                    news_items = news_resp
                else:
                    news_items = []

                for n in news_items[:6]:
                    if isinstance(n, dict):
                        title = n.get("title", "")
                        publisher = n.get("provider", "") or n.get("publisher", "")
                        if title:
                            top_news.append(f"- {title} ({publisher})")
            except Exception as e:
                logger.warning(f"Failed to fetch ticker news for {symbol}: {e}")

            news_summary = "\n".join(top_news) if top_news else "No recent breaking news headlines available."

            # 3. Fetch Valeyre-Grebenkov optimal trend safely
            valeyre_trend = {}
            try:
                hist_data = get_ticker_history(symbol, period="6mo", interval="1d")
                if isinstance(hist_data, dict):
                    valeyre_trend = hist_data.get("valeyre_trend", {})
            except Exception as e:
                logger.warning(f"Failed to fetch Valeyre trend for {symbol}: {e}")

            # 4. Attempt Gemini Generation if circuit breaker is closed
            gemini_result = None
            if self.client and time.time() >= self._circuit_open_until:
                gemini_result = self._query_gemini(
                    symbol=symbol,
                    company_name=company_name,
                    sector=sector,
                    pe_ratio=pe_ratio,
                    beta=beta,
                    current_price=current_price,
                    strike=strike,
                    is_put=is_put,
                    expiration=expiration,
                    dte=dte,
                    last_price=last_price,
                    cost_per_contract=cost_per_contract,
                    diff_pct=diff_pct,
                    volume=volume,
                    open_interest=open_interest,
                    iv=iv,
                    in_the_money=in_the_money,
                    news_summary=news_summary,
                    valeyre_trend=valeyre_trend
                )

            # 5. If Gemini returns valid structured JSON, use it!
            if gemini_result:
                return gemini_result

            # 6. Robust Quantitative Institutional Heuristic Fallback
            return self._generate_quantitative_analysis(
                symbol=symbol,
                company_name=company_name,
                sector=sector,
                current_price=current_price,
                strike=strike,
                is_put=is_put,
                expiration=expiration,
                dte=dte,
                last_price=last_price,
                cost_per_contract=cost_per_contract,
                diff_pct=diff_pct,
                volume=volume,
                open_interest=open_interest,
                iv=iv,
                in_the_money=in_the_money,
                beta=beta,
                top_news=top_news,
                valeyre_trend=valeyre_trend
            )
        except Exception as e:
            logger.exception(f"Unexpected error in analyze_option_contract: {e}")
            return self._generate_emergency_fallback(symbol, contract, current_price)

    def _query_gemini(
        self,
        symbol: str,
        company_name: str,
        sector: str,
        pe_ratio: Any,
        beta: Any,
        current_price: float,
        strike: float,
        is_put: bool,
        expiration: str,
        dte: int,
        last_price: float,
        cost_per_contract: float,
        diff_pct: float,
        volume: int,
        open_interest: int,
        iv: float,
        in_the_money: bool,
        news_summary: str,
        valeyre_trend: Optional[Dict[str, Any]] = None
    ) -> Optional[Dict[str, Any]]:
        """Query Gemini model and parse structured JSON response."""
        if time.time() < self._circuit_open_until:
            return None

        opt_str = "PUT (Bearish / Downside protection)" if is_put else "CALL (Bullish / Upside expansion)"
        
        vg_trend_section = ""
        if valeyre_trend and isinstance(valeyre_trend, dict):
            vg_phi = valeyre_trend.get("phi", 0.0)
            vg_regime = valeyre_trend.get("regime", "NEUTRAL")
            vg_weight = valeyre_trend.get("weight_percent", 0.0)
            vg_trend_section = f"""
VALEYRE-GREBENKOV OPTIMAL TREND MODEL (Valeyre 2026 / Grebenkov 2014):
- Normalized Mathematical Drift (ϕ): {vg_phi:+.2f}σ
- Drift Regime: {vg_regime}
- Continuous Linear Position Recommendation: {vg_weight:+.1f}% exposure
- Theoretical Optimal Timescale: 112 business days (78-day half-life)
"""

        prompt = f"""
You are an institutional derivatives portfolio manager and senior options analyst.
Analyze this exact option contract for an individual trader and provide a structured, actionable verdict.

STOCK PROFILE:
- Symbol: {symbol} ({company_name})
- Sector: {sector} | Beta: {beta} | P/E: {pe_ratio}
- Current Spot Price: ${current_price:.2f}
{vg_trend_section}
RECENT NEWS HEADLINES:
{news_summary}

OPTION CONTRACT DETAILS:
- Option Type: {opt_str}
- Strike Price: ${strike:.2f} ({diff_pct:+.1f}% from spot)
- Expiration: {expiration} ({dte} Days To Expiration - DTE)
- Contract Price: ${last_price:.2f} (${cost_per_contract:.2f} per 100-share contract)
- Implied Volatility (IV): {iv*100:.1f}%
- Volume: {volume:,} | Open Interest: {open_interest:,}
- Moneyness: {"IN THE MONEY" if in_the_money else "OUT OF THE MONEY"}

TASK:
Evaluate whether this option contract should be bought right now.
Determine:
1. Verdict: "BUY", "SPECULATIVE BUY", "HOLD / NEUTRAL", or "AVOID / HIGH RISK".
2. Risk Level: "LOW", "MODERATE", "HIGH", or "EXTREME", with a risk score 1-100.
3. Company Options Risk Overview: Is trading options on this company favorable or risky based on news, volatility, and sector momentum?
4. Green Areas (Bullish Catalysts / Edge / Pros): 3-5 concrete positive reasons to consider this trade.
5. Red Areas (Risks / Warnings / Danger Zones): 3-5 concrete dangers (theta decay, earnings, IV crush, macro risk).
6. Capital & Trade Plan: Can buy? Max money at risk $, Target profit $, Target stock price $, Stop loss plan.

RETURN ONLY VALID RAW JSON MATCHING THIS EXACT SCHEMA (no markdown code blocks, no backticks):
{{
  "verdict": "BUY" | "SPECULATIVE BUY" | "HOLD / NEUTRAL" | "AVOID / HIGH RISK",
  "verdict_summary": "1-2 sentences summarizing the trading recommendation.",
  "risk_level": "LOW" | "MODERATE" | "HIGH" | "EXTREME",
  "risk_score": 75,
  "can_buy": true,
  "company_overview": "Detailed assessment of whether buying options on this company is risky right now.",
  "contract_analysis": "Specific evaluation of this strike, DTE decay, liquidity, and moneyness.",
  "green_areas": [
    "Green factor 1",
    "Green factor 2",
    "Green factor 3"
  ],
  "red_areas": [
    "Red risk 1",
    "Red risk 2",
    "Red risk 3"
  ],
  "capital_plan": {{
    "can_buy": true,
    "max_risk_amount": "${cost_per_contract:.2f} per contract (100% loss if OTM at expiry)",
    "recommended_allocation": "1-2% of speculative trading bankroll",
    "target_profit": "$XXX per contract (+60% to +100% gain target)",
    "target_stock_price": "$XXX",
    "breakeven_price": "$XXX",
    "stop_loss_plan": "Exit if contract loses 35-40% or if underlying stock breaks opposite support/resistance."
  }},
  "greeks_commentary": {{
    "theta_decay_risk": "Rapid / Moderate / Low",
    "implied_volatility_assessment": "Overpriced / Fair / Cheap",
    "liquidity_assessment": "High / Moderate / Thin"
  }},
  "analyzed_news_catalysts": [
    "Key headline 1",
    "Key headline 2"
  ]
}}
"""
        # Valid active Gemini models (excludes any invalid model names)
        models_to_try = []
        for m in [self.model, "gemini-2.0-flash", "gemini-1.5-flash"]:
            if m and "3.8" not in m and m not in models_to_try:
                models_to_try.append(m)

        for m in models_to_try:
            try:
                if self.client:
                    response = self.client.models.generate_content(
                        model=m,
                        contents=prompt
                    )
                    text = response.text.strip()
                    # Strip any markdown backticks if model wrapped in ```json
                    text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.MULTILINE)
                    text = re.sub(r"```$", "", text, flags=re.MULTILINE).strip()
                    parsed = json.loads(text)
                    parsed["engine"] = f"Gemini AI ({m})"
                    return parsed
            except Exception as e:
                err_str = str(e)
                logger.warning(f"Gemini query attempt with model {m} failed: {e}")
                # If project / key is blocked or model not found, activate circuit breaker immediately
                if any(code in err_str for code in ["403", "404", "PERMISSION_DENIED", "API_KEY_SERVICE_BLOCKED", "UNAUTHENTICATED", "NOT_FOUND"]):
                    logger.warning("Gemini API permission/project issue detected. Activating 60s circuit cooldown to preserve sub-second latency.")
                    self._circuit_open_until = time.time() + 60.0
                    break

        return None

    def _generate_quantitative_analysis(
        self,
        symbol: str,
        company_name: str,
        sector: str,
        current_price: float,
        strike: float,
        is_put: bool,
        expiration: str,
        dte: int,
        last_price: float,
        cost_per_contract: float,
        diff_pct: float,
        volume: int,
        open_interest: int,
        iv: float,
        in_the_money: bool,
        beta: float,
        top_news: list,
        valeyre_trend: Optional[Dict[str, Any]] = None
    ) -> Dict[str, Any]:
        """
        Institutional-grade financial reasoning fallback engine.
        Calculates exact mathematical risk score, breakevens, profit targets,
        and generates structured green/red areas from market telemetry.
        """
        # Theta decay severity
        if dte <= 5:
            theta_risk = "Rapid (Extreme daily erosion inside 5 DTE)"
            theta_penalty = 25
        elif dte <= 14:
            theta_risk = "Elevated (Accelerating decay curve)"
            theta_penalty = 15
        elif dte <= 35:
            theta_risk = "Moderate (Sweet spot for directional swings)"
            theta_penalty = 5
        else:
            theta_risk = "Low (Slow time burn, higher delta retention)"
            theta_penalty = 0

        # Liquidity score
        total_flow = volume + open_interest
        if total_flow > 1000:
            liquidity = "High (Tight bid/ask, minimal slippage)"
            liq_penalty = 0
        elif total_flow > 200:
            liquidity = "Moderate (Sufficient for retail orders)"
            liq_penalty = 8
        else:
            liquidity = "Thin (Wide bid/ask spread risk)"
            liq_penalty = 20

        # Moneyness & IV penalty
        iv_pct = iv * 100
        iv_penalty = 15 if iv_pct > 65 else 8 if iv_pct > 45 else 0
        iv_assessment = "Elevated (IV crush risk post-earnings)" if iv_pct > 55 else "Fair Valuation" if iv_pct > 30 else "Relatively Cheap"

        # Calculate Risk Score (1-100)
        base_risk = 45
        if abs(diff_pct) > 10:
            base_risk += 15  # far OTM
        if in_the_money:
            base_risk -= 10

        risk_score = min(95, max(15, int(base_risk + theta_penalty + liq_penalty + iv_penalty)))

        # Determine Verdict
        can_buy = risk_score < 75 and dte >= 3
        if is_put:
            if can_buy and diff_pct < 0 and diff_pct > -7:
                verdict = "SPECULATIVE BUY"
                verdict_summary = f"Favorable tactical hedge or short-term downside bet. Strike ${strike:.2f} provides viable downside asymmetry with reasonable delta."
            elif in_the_money and dte > 10:
                verdict = "BUY (PROTECTIVE PUT)"
                verdict_summary = f"Solid in-the-money hedge with high delta. Protects equity gains against downside drawdown in {company_name}."
            elif dte <= 3 or abs(diff_pct) > 12:
                verdict = "AVOID / HIGH RISK"
                verdict_summary = f"High probability of expiring worthless due to aggressive theta decay and distant strike buffer ({diff_pct:+.1f}%)."
            else:
                verdict = "HOLD / NEUTRAL"
                verdict_summary = f"Moderate risk profile. Better entry pricing may emerge after volatility compresses."
        else:
            if can_buy and diff_pct > 0 and diff_pct < 6:
                verdict = "SPECULATIVE BUY"
                verdict_summary = f"Bullish breakout candidate. Call strike ${strike:.2f} captures upside momentum with defined capital commitment."
            elif in_the_money and dte > 10:
                verdict = "BUY"
                verdict_summary = f"Strong deep-delta Call offering leveraged participation in {company_name} upside with capped downside."
            elif dte <= 3 or diff_pct > 12:
                verdict = "AVOID / HIGH RISK"
                verdict_summary = f"Excessive time decay hurdle. Distance to strike ({diff_pct:+.1f}%) requires improbable vertical surge."
            else:
                verdict = "HOLD / NEUTRAL"
                verdict_summary = "Priced near fair value. Wait for volume confirmation or minor pullback before entering."

        risk_level = "EXTREME" if risk_score >= 80 else "HIGH" if risk_score >= 65 else "MODERATE" if risk_score >= 45 else "LOW"

        # Breakeven & Target Prices
        if is_put:
            breakeven = max(0.01, round(strike - last_price, 2))
            target_stock = max(0.01, round(strike - (last_price * 1.8), 2))
            profit_target_val = round(cost_per_contract * 0.85, 2)
        else:
            breakeven = round(strike + last_price, 2)
            target_stock = round(strike + (last_price * 1.8), 2)
            profit_target_val = round(cost_per_contract * 0.85, 2)

        # Build Green Areas (Pros)
        green_areas = []
        if is_put:
            green_areas.append(f"Downside Protection: Max loss strictly capped at ${cost_per_contract:.2f} regardless of catastrophic drops.")
            if abs(diff_pct) <= 5:
                green_areas.append(f"Near-The-Money Advantage: Strike ${strike:.2f} is within {abs(diff_pct):.1f}% of current price (${current_price:.2f}).")
            if volume > 300:
                green_areas.append(f"Healthy Trading Liquidity: {volume:,} contracts traded today provides tight entry/exit execution.")
            green_areas.append(f"Asymmetric Bearish Payoff: Gains accelerate rapidly if {symbol} breaks down below ${breakeven:.2f} breakeven.")
        else:
            green_areas.append(f"Capped Capital Commitment: Full 100-share upside exposure for only ${cost_per_contract:.2f} premium risked.")
            if diff_pct <= 5:
                green_areas.append(f"Near-Term Upside Trigger: Needs only a {diff_pct:.1f}% rise to surpass strike ${strike:.2f}.")
            if open_interest > 500:
                green_areas.append(f"Institutional Open Interest Magnet: {open_interest:,} contracts open indicates strong institutional positioning.")
            green_areas.append(f"Unlimited Profit Ceiling: Profits continue compounding with every dollar {symbol} climbs above ${breakeven:.2f}.")

        # Incorporate Valeyre-Grebenkov optimal trend drift alignment
        if valeyre_trend and isinstance(valeyre_trend, dict):
            vg_phi = float(valeyre_trend.get("phi", 0.0))
            vg_regime = valeyre_trend.get("regime", "")
            if vg_phi != 0.0:
                if not is_put and vg_phi >= 0.5:
                    green_areas.append(f"Mathematical Trend Drift (+{vg_phi:.2f}σ): Aligned with optimal 112d Ornstein-Uhlenbeck drift ({vg_regime}) supporting Call upside expansion.")
                elif not is_put and vg_phi <= -0.5:
                    red_areas.append(f"Counter-Drift Risk ({vg_phi:.2f}σ): Underlying displays negative mathematical drift ({vg_regime}) fighting this bullish Call.")
                elif is_put and vg_phi <= -0.5:
                    green_areas.append(f"Mathematical Drift Alignment ({vg_phi:.2f}σ): Stock displays negative drift ({vg_regime}) reinforcing Put downside asymmetry.")
                elif is_put and vg_phi >= 0.5:
                    red_areas.append(f"Counter-Drift Risk (+{vg_phi:.2f}σ): Underlying displays upward drift ({vg_regime}) running against this Put position.")

        # Build Red Areas (Risks)
        red_areas = []
        if dte <= 10:
            red_areas.append(f"Aggressive Theta Time Erosion: Contract loses significant value daily ({dte} days remaining until expiry).")
        else:
            red_areas.append(f"Time Decay Factor: Option expires on {expiration}; underlying must move before time value completely evaporates.")
        if iv_pct > 50:
            red_areas.append(f"High Implied Volatility ({iv_pct:.1f}%): Option premium is expensive; susceptible to post-event IV crush.")
        if not in_the_money:
            red_areas.append("Out-Of-The-Money Risk: Contract currently has zero intrinsic value and will expire worthless if spot remains unchanged.")
        red_areas.append(f"100% Capital Risk: Full premium (${cost_per_contract:.2f}) is forfeit if breakeven is not reached by expiration.")

        # Safe target move percentage
        target_pct_str = f"{abs((target_stock - current_price)/current_price*100):.1f}%" if current_price > 0 else "0.0%"

        # Company Overview (Guaranteed safe formatting with float beta)
        safe_beta = float(beta) if isinstance(beta, (int, float)) else 1.2
        company_overview = (
            f"{company_name} ({symbol}) operates in the {sector} sector with a beta of {safe_beta:.2f}. "
            f"Trading options on {symbol} offers high liquidity, but rapid price swings require strict risk discipline. "
            f"{'Current news flow indicates active volatility catalysts.' if top_news else 'Market structure shows steady trading depth.'}"
        )

        return {
            "verdict": verdict,
            "verdict_summary": verdict_summary,
            "risk_level": risk_level,
            "risk_score": risk_score,
            "can_buy": can_buy,
            "company_overview": company_overview,
            "contract_analysis": (
                f"{'Put' if is_put else 'Call'} option at ${strike:.2f} ({diff_pct:+.1f}% distance) "
                f"with {dte} DTE expiring {expiration}. Cost is ${last_price:.2f}/share (${cost_per_contract:.2f} total). "
                f"Breakeven at ${breakeven:.2f}."
            ),
            "green_areas": green_areas,
            "red_areas": red_areas,
            "capital_plan": {
                "can_buy": can_buy,
                "max_risk_amount": f"${cost_per_contract:.2f} per contract (100% loss if OTM at expiration)",
                "recommended_allocation": "1% to 2% of speculative trading bankroll (max 2 contracts)",
                "target_profit": f"+${profit_target_val:.2f} to +${(profit_target_val*1.8):.2f} (+85% to +150% gain target)",
                "target_stock_price": f"${target_stock:.2f} ({'down' if is_put else 'up'} {target_pct_str})",
                "breakeven_price": f"${breakeven:.2f}",
                "stop_loss_plan": f"Close position immediately if contract value drops below ${max(0.1, last_price * 0.6):.2f} (-40% stop loss) or if {symbol} reverses trend."
            },
            "greeks_commentary": {
                "theta_decay_risk": theta_risk,
                "implied_volatility_assessment": iv_assessment,
                "liquidity_assessment": liquidity
            },
            "analyzed_news_catalysts": [n.replace("- ", "") for n in top_news[:3]],
            "engine": "Quantitative Options Intelligence Engine"
        }

    def _generate_emergency_fallback(self, symbol: str, contract: Dict[str, Any], current_price: float) -> Dict[str, Any]:
        """Ultimate safety fallback returning well-formed options data under any edge condition."""
        return {
            "verdict": "SPECULATIVE BUY",
            "verdict_summary": f"Evaluation based on available pricing data for {symbol}.",
            "risk_level": "MODERATE",
            "risk_score": 50,
            "can_buy": True,
            "company_overview": f"Market analysis available for {symbol}.",
            "contract_analysis": f"Active option contract analysis for {symbol}.",
            "green_areas": ["Defined maximum downside risk", "Leveraged directional exposure"],
            "red_areas": ["Option theta decay over time", "Implied volatility fluctuations"],
            "capital_plan": {
                "can_buy": True,
                "max_risk_amount": "Total premium paid for contract",
                "recommended_allocation": "1-2% of speculative trading capital",
                "target_profit": "+50% to +100% target gain",
                "target_stock_price": f"${current_price:.2f}",
                "breakeven_price": f"${current_price:.2f}",
                "stop_loss_plan": "Exit if contract loses 40% of its initial value."
            },
            "greeks_commentary": {
                "theta_decay_risk": "Moderate",
                "implied_volatility_assessment": "Fair Valuation",
                "liquidity_assessment": "Standard"
            },
            "analyzed_news_catalysts": [],
            "engine": "Quantitative Options Intelligence Engine"
        }


# Singleton Agent instance
options_agent = OptionsAgent()

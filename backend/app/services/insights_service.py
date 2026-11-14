"""
Stock "Insights" from Yahoo Finance's insights endpoint (third-party research summarised by Yahoo):
  - Trading Central: short / intermediate / long term technical outlook, support / resistance / stop loss, valuation
  - Argus Research / Morningstar: rating, target price, bull and bear case, research reports
  - Yahoo company scores vs sector, significant developments

The upstream payload is large and loosely typed, so it is reduced here to a small, stable shape. Missing parts are
omitted (indices and unknown tickers return nothing, ETFs only the technical part); nothing is invented.
"""
import logging
import re
from datetime import datetime, timezone
from typing import Any, Dict, List, Optional

import requests

from ..config import CACHE_TTL_OVERVIEW
from .yfinance_service import get_from_cache, set_in_cache, to_yf_symbol

logger = logging.getLogger(__name__)

INSIGHTS_URL = "https://query1.finance.yahoo.com/ws/insights/v3/finance/insights"
HEADERS = {
    "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36",
    "Accept": "application/json",
}
REPORTS_COUNT = 4
COMPANY_SCORE_KEYS = ["innovativeness", "hiring", "sustainability", "insiderSentiments", "earningsReports", "dividends"]
MAX_SUMMARY_CHARS = 1200
MAX_FILINGS = 4
YAHOO_QUOTE_URL = "https://finance.yahoo.com/quote/{symbol}/"
YAHOO_REPORT_URL = "https://finance.yahoo.com/research/reports/{report_id}"
_SAFE_ID = re.compile(r"^[A-Za-z0-9_\-]{1,120}$")
_YAHOO_HOST = "https://finance.yahoo.com/"


def _report_url(report_id: Optional[str]) -> Optional[str]:
    """Public Yahoo page for a research report. The id comes from upstream, so only a plain id is accepted."""
    return YAHOO_REPORT_URL.format(report_id=report_id) if report_id and _SAFE_ID.match(str(report_id)) else None


def _yahoo_url(url: Optional[str]) -> Optional[str]:
    """Only links that stay on finance.yahoo.com are passed to the browser."""
    return url if isinstance(url, str) and url.startswith(_YAHOO_HOST) else None


def _day_from_ms(ms: Any) -> Optional[str]:
    n = _num(ms)
    if n is None:
        return None
    try:
        return datetime.fromtimestamp(n / 1000, tz=timezone.utc).strftime("%Y-%m-%d")
    except (OverflowError, OSError, ValueError):
        return None


def _num(v: Any) -> Optional[float]:
    """Yahoo sends plain numbers, or {'raw': n} when `formatted` is on for some fields."""
    if isinstance(v, dict):
        v = v.get("raw")
    if isinstance(v, bool) or v is None:
        return None
    try:
        return float(v)
    except (TypeError, ValueError):
        return None


def _outlook(block: Optional[Dict[str, Any]]) -> Optional[Dict[str, Any]]:
    if not block or not block.get("direction"):
        return None
    return {
        "direction": block.get("direction"),
        "score": _num(block.get("score")),
        "score_description": block.get("scoreDescription"),
        "state": block.get("stateDescription"),
        "sector_direction": block.get("sectorDirection"),
        "index_direction": block.get("indexDirection"),
    }


def _clip(text: Optional[str], limit: int = MAX_SUMMARY_CHARS) -> Optional[str]:
    if not text:
        return None
    text = " ".join(str(text).split())
    return text if len(text) <= limit else text[: limit - 1].rstrip() + "…"


def _shape(sym: str, raw: Dict[str, Any]) -> Dict[str, Any]:
    info = raw.get("instrumentInfo") or {}
    tech = info.get("technicalEvents") or {}
    key_tech = info.get("keyTechnicals") or {}
    val = info.get("valuation") or {}
    rec = raw.get("recommendation") or {}
    snap = raw.get("companySnapshot") or {}
    upsell = raw.get("upsell") or {}

    outlook = {
        "provider": tech.get("provider"),
        "short_term": _outlook(tech.get("shortTermOutlook")),
        "intermediate_term": _outlook(tech.get("intermediateTermOutlook")),
        "long_term": _outlook(tech.get("longTermOutlook")),
    }
    if not any(outlook[k] for k in ("short_term", "intermediate_term", "long_term")):
        outlook = None

    levels = {
        "provider": key_tech.get("provider"),
        "support": _num(key_tech.get("support")),
        "resistance": _num(key_tech.get("resistance")),
        "stop_loss": _num(key_tech.get("stopLoss")),
    }
    if all(levels[k] is None for k in ("support", "resistance", "stop_loss")):
        levels = None

    valuation = (
        {
            "description": val.get("description"),
            "discount": val.get("discount"),
            "relative_value": val.get("relativeValue"),
            "provider": val.get("provider"),
        }
        if val.get("description")
        else None
    )

    recommendation = (
        {"rating": rec.get("rating"), "target_price": _num(rec.get("targetPrice")), "provider": rec.get("provider")}
        if rec.get("rating") or rec.get("targetPrice")
        else None
    )

    company_scores = None
    comp, sect = snap.get("company") or {}, snap.get("sector") or {}
    if any(_num(comp.get(k)) is not None for k in COMPANY_SCORE_KEYS):
        company_scores = {
            "sector": snap.get("sectorInfo"),
            "metrics": [
                {"key": k, "company": _num(comp.get(k)), "sector": _num(sect.get(k))}
                for k in COMPANY_SCORE_KEYS
                if _num(comp.get(k)) is not None
            ],
        }

    bull = [str(x) for x in (upsell.get("msBullishSummary") or []) if x]
    bear = [str(x) for x in (upsell.get("msBearishSummary") or []) if x]
    thesis = (
        {
            "bull": bull,
            "bear": bear,
            "provider": "Morningstar" if "MORNINGSTAR" in str(upsell.get("upsellReportType", "")).upper() else None,
            "published": upsell.get("msBullishBearishSummariesPublishDate"),
        }
        if bull or bear
        else None
    )

    reports: List[Dict[str, Any]] = []
    for r in (raw.get("reports") or [])[:REPORTS_COUNT]:
        title = r.get("title") or r.get("headHtml")
        if not title:
            continue
        reports.append(
            {
                "title": title,
                "provider": r.get("provider"),
                "type": r.get("reportType"),
                "date": r.get("reportDate"),
                "summary": _clip(r.get("reportTitle")),
                "url": _report_url(r.get("id")),
                "tickers": [str(t) for t in (r.get("tickers") or [])][:12],
            }
        )

    developments = [
        {"headline": d.get("headline"), "date": d.get("date")} for d in (raw.get("sigDevs") or []) if d.get("headline")
    ][:5]

    filings: List[Dict[str, Any]] = []
    for f in (raw.get("secReports") or [])[:MAX_FILINGS]:
        url = _yahoo_url(f.get("edgarUrl"))
        if not f.get("formType") or not url:
            continue
        filings.append(
            {
                "form_type": f.get("formType"),
                "title": f.get("title"),
                "description": f.get("description"),
                "date": _day_from_ms(f.get("filingDate")),
                "url": url,
            }
        )

    result = {
        "symbol": sym,
        "source_url": YAHOO_QUOTE_URL.format(symbol=to_yf_symbol(sym)),
        "outlook": outlook,
        "key_levels": levels,
        "valuation": valuation,
        "recommendation": recommendation,
        "company_scores": company_scores,
        "thesis": thesis,
        "reports": reports,
        "developments": developments,
        "filings": filings,
    }
    result["has_insights"] = any(result[k] for k in ("outlook", "key_levels", "valuation", "recommendation", "company_scores", "thesis", "reports", "developments", "filings"))
    return result


def get_ticker_insights(symbol: str) -> Dict[str, Any]:
    """Insights for one ticker. Never raises: failures return has_insights=False (and are not cached)."""
    sym = (symbol or "").strip().upper()
    empty = {"symbol": sym, "has_insights": False}
    if not sym:
        return empty

    cache_key = f"insights_{sym}"
    cached = get_from_cache(cache_key)
    if cached is not None:
        return cached

    params = {
        "disableRelatedReports": "true",
        "formatted": "true",
        "getAllResearchReports": "true",
        "reportsCount": REPORTS_COUNT,
        "ssl": "true",
        "symbols": to_yf_symbol(sym),
        "lang": "en-US",
        "region": "US",
    }
    try:
        resp = requests.get(INSIGHTS_URL, params=params, headers=HEADERS, timeout=12)
        resp.raise_for_status()
        payload = (resp.json().get("finance") or {})
        results = payload.get("result") or []
        data = _shape(sym, results[0]) if results else empty
    except Exception as e:
        logger.warning(f"Insights fetch failed for {sym}: {e}")
        return {**empty, "error": "Insights are temporarily unavailable"}

    set_in_cache(cache_key, data, CACHE_TTL_OVERVIEW)
    return data

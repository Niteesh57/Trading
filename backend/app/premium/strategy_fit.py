"""Versioned research evidence for the Premium catalogue."""
import gzip
import json
import logging
from pathlib import Path

from .service import ENGINE_VERSION, DataError, SourceUnavailable

MOMENTUM = "relative_strength_6m"
PATH = Path(__file__).with_suffix(".json")
logger = logging.getLogger(__name__)


def read_evidence():
    try:
        evidence = json.loads(PATH.read_text(encoding="utf-8"))
        if evidence["engine_version"] == ENGINE_VERSION:
            return evidence
    except (OSError, ValueError, KeyError):
        logger.warning("Premium strategy evidence could not be loaded")
    return {"rows": {}, "momentum_trades": {}}


def momentum_chart(symbol):
    symbol = symbol.upper()
    evidence = read_evidence()
    row = next((row for row in evidence["rows"].get(MOMENTUM, []) if row["symbol"] == symbol), None)
    if row is None:
        raise DataError("No published relative-strength evidence for this symbol.")
    try:
        with gzip.open(PATH.with_name("strategy_fit_prices.json.gz"), "rt", encoding="utf-8") as source:
            candles = json.load(source)[symbol]
    except (OSError, ValueError, KeyError) as exc:
        raise SourceUnavailable("The saved research chart could not be loaded.") from exc
    return {"evidence": row, "candles": candles, "trades": evidence["momentum_trades"][symbol]}

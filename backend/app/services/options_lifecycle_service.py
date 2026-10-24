import logging
from datetime import datetime, timezone
from typing import Optional, List, Dict, Any
from ..repositories import options_portfolio_repository as options_repo
from ..models.options_portfolio_model import (
    OptionPositionCreate,
    OptionPositionResponse,
    PositionSquareOffRequest,
    PortfolioResponse
)
from .yfinance_service import get_ticker_overview, get_ticker_options

logger = logging.getLogger(__name__)


def compute_dte(expiration_date_str: Optional[str]) -> Optional[str]:
    """Calculate Days to Expiration (DTE) relative to now in UTC."""
    if not expiration_date_str:
        return None
    try:
        parts = [int(p) for p in expiration_date_str.split("-")]
        exp_dt = datetime(parts[0], parts[1], parts[2], 21, 0, 0, tzinfo=timezone.utc)
        now_dt = datetime.now(timezone.utc)
        diff_days = (exp_dt.date() - now_dt.date()).days
        if diff_days > 0:
            return f"{diff_days}d"
        elif diff_days == 0:
            return "0DTE"
        else:
            return "Expired"
    except Exception:
        return None


def is_past_expiration(expiration_date_str: Optional[str]) -> bool:
    """Check if the expiration date has already passed."""
    if not expiration_date_str:
        return False
    try:
        parts = [int(p) for p in expiration_date_str.split("-")]
        exp_date = datetime(parts[0], parts[1], parts[2], tzinfo=timezone.utc).date()
        today = datetime.now(timezone.utc).date()
        return today > exp_date
    except Exception:
        return False


def format_position_response(pos: Dict[str, Any]) -> OptionPositionResponse:
    """Format raw repository dictionary into typed OptionPositionResponse."""
    asset_type = pos.get("asset_type", "OPTION").upper()
    multiplier = 100 if asset_type == "OPTION" else 1
    contracts = int(pos.get("contracts", 1))
    entry_price = float(pos.get("entry_price") or 0.0)
    current_price = float(pos.get("current_price")) if pos.get("current_price") is not None else entry_price
    close_price = float(pos.get("close_price")) if pos.get("close_price") is not None else None
    action = pos.get("action", "BUY").upper()
    status = pos.get("status", "OPEN").upper()

    total_cost = entry_price * contracts * multiplier
    market_val = current_price * contracts * multiplier if status == "OPEN" else (
        (close_price or 0.0) * contracts * multiplier
    )

    unrealized_pl = float(pos.get("unrealized_pl") or 0.0)
    realized_pl = float(pos.get("realized_pl") or 0.0)

    dte = compute_dte(pos.get("expiration_date"))

    return OptionPositionResponse(
        id=int(pos["id"]),
        portfolio_id=int(pos["portfolio_id"]),
        user_id=str(pos["user_id"]),
        symbol=str(pos["symbol"]).upper(),
        asset_type=asset_type,
        option_type=pos.get("option_type"),
        strike_price=float(pos["strike_price"]) if pos.get("strike_price") is not None else None,
        expiration_date=pos.get("expiration_date"),
        contract_symbol=pos.get("contract_symbol"),
        action=action,
        contracts=contracts,
        entry_price=entry_price,
        current_price=current_price if status == "OPEN" else None,
        close_price=close_price,
        status=status,
        total_cost=round(total_cost, 2),
        market_value=round(market_val, 2),
        unrealized_pl=round(unrealized_pl, 2),
        realized_pl=round(realized_pl, 2),
        dte=dte,
        open_date=str(pos.get("open_date") or ""),
        close_date=pos.get("close_date"),
        notes=pos.get("notes")
    )


def add_option_trade(user_id: str, portfolio_id: int, trade: OptionPositionCreate) -> OptionPositionResponse:
    """Execute / record an option or stock position from Option Chain or trade ticket."""
    created = options_repo.create_position(user_id, portfolio_id, trade.model_dump())
    return format_position_response(created)


def mark_positions_to_market(user_id: str) -> None:
    """
    Automated Mark-to-Market Engine:
    1. Checks all OPEN contracts for expiration.
    2. For expired contracts, executes automated payoff settlement (ITM vs OTM).
    3. For live contracts, updates current premium and unrealized P&L.
    """
    open_positions = options_repo.get_open_positions_by_user(user_id)
    if not open_positions:
        return

    # Cache underlying quotes per ticker to minimize API latency
    underlying_quotes = {}

    for pos in open_positions:
        pos_id = pos["id"]
        sym = pos["symbol"].upper()
        exp_str = pos.get("expiration_date")
        strike = float(pos.get("strike_price") or 0.0)
        opt_type = (pos.get("option_type") or "CALL").upper()
        action = pos.get("action", "BUY").upper()
        contracts = int(pos.get("contracts", 1))
        entry_price = float(pos.get("entry_price") or 0.0)

        # 1. Check if contract has expired
        if is_past_expiration(exp_str):
            # Fetch underlying stock closing price at or near expiration
            if sym not in underlying_quotes:
                ov = get_ticker_overview(sym)
                underlying_quotes[sym] = float(ov.get("currentPrice") or 0.0)
            stock_price = underlying_quotes[sym]

            # Payoff calculation
            if opt_type == "CALL":
                intrinsic = max(0.0, stock_price - strike)
            else:
                intrinsic = max(0.0, strike - stock_price)

            # Realized P&L
            if action == "BUY":
                realized = (intrinsic - entry_price) * contracts * 100
            else:
                realized = (entry_price - intrinsic) * contracts * 100

            now_iso = datetime.now(timezone.utc).isoformat()
            options_repo.expire_position(pos_id, intrinsic, round(realized, 2), exp_str or now_iso)
            logger.info(f"[OptionsLifecycle] Position {pos_id} {sym} expired. Intrinsic: {intrinsic}, Realized: {realized}")
            continue

        # 2. Live Mark-to-Market Price Update
        live_premium = None
        contract_sym = pos.get("contract_symbol")
        
        # Try fetching real option contract chain quote
        try:
            chain = get_ticker_options(sym, expiration=exp_str)
            target_list = chain.get("calls" if opt_type == "CALL" else "puts", [])
            for c in target_list:
                if (contract_sym and c.get("contractSymbol") == contract_sym) or (abs(float(c.get("strike", 0)) - strike) < 0.01):
                    live_premium = float(c.get("lastPrice") or c.get("ask") or c.get("bid") or 0.0)
                    break
        except Exception as e:
            logger.debug(f"[OptionsLifecycle] Option quote fetch failed for {sym}: {e}")

        # Fallback to underlying price intrinsic delta approximation if chain isn't available
        if live_premium is None or live_premium <= 0:
            if sym not in underlying_quotes:
                ov = get_ticker_overview(sym)
                underlying_quotes[sym] = float(ov.get("currentPrice") or 0.0)
            cur_stock = underlying_quotes[sym]
            if cur_stock > 0 and strike > 0:
                if opt_type == "CALL":
                    intrinsic = max(0.01, cur_stock - strike)
                else:
                    intrinsic = max(0.01, strike - cur_stock)
                # maintain time value proportion
                live_premium = max(0.01, intrinsic)
            else:
                live_premium = float(pos.get("current_price") or entry_price)

        # Calculate unrealized return
        if action == "BUY":
            unrealized = (live_premium - entry_price) * contracts * 100
        else:
            unrealized = (entry_price - live_premium) * contracts * 100

        options_repo.update_position_pricing(pos_id, round(live_premium, 4), round(unrealized, 2))


def execute_square_off(user_id: str, position_id: int, req: PositionSquareOffRequest) -> OptionPositionResponse:
    """
    Square-off an open position early:
    - If user bought (Long), executes Sell to Close.
    - If user sold (Short), executes Buy to Close.
    - Locks in realized P&L and updates status to 'CLOSED'.
    """
    pos = options_repo.get_position_by_id(position_id, user_id)
    if not pos:
        raise ValueError("Position not found or unauthorized.")
    if pos.get("status") != "OPEN":
        raise ValueError("Position is already closed or expired.")

    asset_type = pos.get("asset_type", "OPTION").upper()
    multiplier = 100 if asset_type == "OPTION" else 1
    contracts = int(pos.get("contracts", 1))
    entry_price = float(pos.get("entry_price") or 0.0)
    action = pos.get("action", "BUY").upper()

    # Determine exit price
    if req.exit_price is not None and req.exit_price >= 0:
        exit_price = float(req.exit_price)
    else:
        exit_price = float(pos.get("current_price") or entry_price)

    # Realized P&L
    if action == "BUY":
        realized = (exit_price - entry_price) * contracts * multiplier
    else:
        realized = (entry_price - exit_price) * contracts * multiplier

    now_iso = datetime.now(timezone.utc).isoformat()
    options_repo.square_off_position(position_id, round(exit_price, 4), round(realized, 2), now_iso)

    updated_pos = options_repo.get_position_by_id(position_id, user_id)
    return format_position_response(updated_pos)


def get_user_portfolio_details(user_id: str) -> List[PortfolioResponse]:
    """Retrieve all portfolios for a user with updated mark-to-market positions."""
    # First refresh active pricing
    try:
        mark_positions_to_market(user_id)
    except Exception as e:
        logger.warning(f"[OptionsLifecycle] Mark-to-market pricing error: {e}")

    raw_portfolios = options_repo.get_portfolios_by_user(user_id)
    result = []

    for p in raw_portfolios:
        p_id = p["id"]
        positions_raw = options_repo.get_positions_by_portfolio(p_id)
        formatted_positions = [format_position_response(pos) for pos in positions_raw]

        open_positions = [pos for pos in formatted_positions if pos.status == "OPEN"]
        closed_positions = [pos for pos in formatted_positions if pos.status in ("CLOSED", "EXPIRED")]

        total_open_val = sum(pos.market_value or 0.0 for pos in open_positions)
        total_unrealized = sum(pos.unrealized_pl for pos in open_positions)
        total_realized = sum(pos.realized_pl for pos in closed_positions)

        result.append(PortfolioResponse(
            id=p_id,
            user_id=p["user_id"],
            name=p["name"],
            total_open_value=round(total_open_val, 2),
            total_unrealized_pl=round(total_unrealized, 2),
            total_realized_pl=round(total_realized, 2),
            open_positions_count=len(open_positions),
            positions=formatted_positions,
            created_at=str(p.get("created_at") or "")
        ))

    return result

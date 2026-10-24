import logging
from collections import defaultdict
from typing import List, Dict, Any
from ..repositories import options_portfolio_repository as options_repo
from ..models.options_portfolio_model import (
    MonthlyPnLItem,
    MonthlyPnLResponse,
    OptionPositionResponse
)
from .options_lifecycle_service import format_position_response

logger = logging.getLogger(__name__)


def get_user_monthly_pnl_report(user_id: str) -> MonthlyPnLResponse:
    """
    Generate Monthly Gains & Losses Financial Journal:
    - Groups closed and expired positions by month (YYYY-MM).
    - Computes realized returns, winning/losing contract breakdown, and win rate %.
    """
    closed_positions = options_repo.get_closed_positions_by_user(user_id)
    if not closed_positions:
        return MonthlyPnLResponse(
            months=[],
            all_time_realized_pl=0.0,
            all_time_win_rate_pct=0.0,
            all_time_trades_count=0
        )

    # Group by month string 'YYYY-MM'
    months_map: Dict[str, List[OptionPositionResponse]] = defaultdict(list)

    total_realized_all = 0.0
    total_winners_all = 0
    total_trades_all = 0

    for pos in closed_positions:
        formatted = format_position_response(pos)
        close_dt = formatted.close_date or formatted.open_date
        month_key = close_dt[:7] if close_dt and len(close_dt) >= 7 else "Recent"

        months_map[month_key].append(formatted)
        total_realized_all += formatted.realized_pl
        total_trades_all += 1
        if formatted.realized_pl > 0:
            total_winners_all += 1

    # Build monthly summaries sorted descending by month
    monthly_items: List[MonthlyPnLItem] = []
    for month_key in sorted(months_map.keys(), reverse=True):
        trades = months_map[month_key]
        month_realized = sum(t.realized_pl for t in trades)
        month_winners = sum(1 for t in trades if t.realized_pl > 0)
        month_losers = sum(1 for t in trades if t.realized_pl < 0)
        win_rate = (month_winners / len(trades) * 100.0) if trades else 0.0

        monthly_items.append(MonthlyPnLItem(
            month=month_key,
            total_realized_pl=round(month_realized, 2),
            total_trades=len(trades),
            winning_trades=month_winners,
            losing_trades=month_losers,
            win_rate_pct=round(win_rate, 1),
            trades=trades
        ))

    all_time_win_rate = (total_winners_all / total_trades_all * 100.0) if total_trades_all > 0 else 0.0

    return MonthlyPnLResponse(
        months=monthly_items,
        all_time_realized_pl=round(total_realized_all, 2),
        all_time_win_rate_pct=round(all_time_win_rate, 1),
        all_time_trades_count=total_trades_all
    )

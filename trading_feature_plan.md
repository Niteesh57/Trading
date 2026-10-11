# Trading Dashboard — Feature Improvement Plan

## What We're Building & Why

After a thorough audit of the entire codebase, I've mapped out exactly what the app already has, what's weak, and what high-value features yfinance (and your existing stack) can unlock **right now** — without adding new external dependencies.

---

## 🗺️ Current State Summary

| Area | What Exists | Quality |
|------|-------------|---------|
| **Price Charts** | OHLCV + RSI, MACD, BB, SMA/EMA, ATR, CCI, Hull MA, Keltner, Donchian, Valeyre | ⭐⭐⭐⭐⭐ Excellent |
| **Options Chain** | Full call/put chain, IV, OI, AI contract analyzer | ⭐⭐⭐⭐ Strong |
| **Financials** | Income/Balance/CashFlow (annual + quarterly) | ⭐⭐⭐⭐ Strong |
| **Analysts** | Price targets, recommendations, upgrades/downgrades | ⭐⭐⭐ Good |
| **Holders** | Institutional, insider, major | ⭐⭐⭐ Good |
| **Market Screener** | Sector/theme movers, gainers/losers | ⭐⭐⭐ Partial |
| **Calendar** | Earnings, IPOs, splits, economic events | ⭐⭐⭐⭐ Strong |
| **Investors Hub** | Profiles, holdings, activity | ⭐⭐⭐⭐ Strong |
| **Live Streaming** | TradingView WebSocket → Yahoo fallback | ⭐⭐⭐⭐ Strong |
| **Intraday Scanner** | ❌ Missing | — |
| **Portfolio Watchlist** | Sidebar (watchlist only, no P&L) | ⭐⭐ Weak |
| **EPS/Revenue Estimates** | ❌ Not exposed via API | — |
| **ESG/Sustainability** | ❌ Missing | — |
| **Relative Strength** | ❌ Missing | — |
| **Multi-Stock Compare** | ❌ Missing | — |
| **Stock Screener (Custom)** | ❌ No custom filter UI | — |

---

## 🔴 What to Remove / Deprecate

| Item | Why Remove |
|------|-----------|
| `WorkAround/` directory | Appears to be scratch/debug files — dead code |
| `test.py` / `test1.py` in root | Debug test files not part of the app |
| Estimated gainers/losers (`gainers_est = 65 if chg_pct > 0.5...`) | Fake data in `screener_service.py` — replace with real yfinance advance/decline |
| Duplicate `clean_val()` functions | Defined in 3 places (`yfinance_service.py`, `technical_analysis.py`, `calendar_service.py`) — consolidate into one shared `utils.py` |

---

## ✅ Feature Roadmap (Prioritized)

---

## Feature 1 — Morning Intraday Scanner 🔥 HIGH PRIORITY

**What it does:** Every morning, ranks the top stocks by momentum score using relative volume, gap %, VWAP position, opening-range breakout, and market relative strength. Produces a **"Today's Watchlist"** view.

**Why it matters:** This is the single most requested pattern in trading UIs — "what should I look at today?"

### Backend: `backend/app/services/scanner_service.py` [NEW]

```python
# Computes for each stock:
#   - gap_pct: (open - prev_close) / prev_close × 100
#   - rvol: current_volume / avg_volume
#   - vwap_position: price vs VWAP
#   - opening_range_signal: ORB breakout detection
#   - relative_strength: stock_return - index_return
#   - momentum_score: composite 0-10 score
```

```python
# Key yfinance calls used:
yf.screen("most_actives", count=100)          # Universe
yf.download(symbols, period="2d", interval="1m")  # Intraday data
# RVOL = today's 10AM volume / historical avg 10AM volume
# Gap = open vs prev close
# VWAP = cumulative(price × volume) / cumulative(volume)
```

### Backend: `backend/app/routers/scanner_router.py` [NEW]
```
GET /api/scanner/morning    → Top 20 momentum stocks with scores
GET /api/scanner/rvol       → High relative volume screener
GET /api/scanner/breakouts  → ORB breakouts with options liquidity filter
```

### Frontend: `frontend/src/components/Scanner/MorningScanner.jsx` [NEW]
```
Scores displayed as colored rank bars (1–10)
Each card shows: Symbol, Score, Gap%, RVOL, VWAP status, Options liquidity
Click → opens Stock Studio for that ticker
```

---

## Feature 2 — Custom Stock Screener UI 🔥 HIGH PRIORITY

**What it does:** A drag-and-drop filter builder using `yf.screen()` with `EquityQuery` that lets users construct custom screens like "P/E < 20 AND Revenue Growth > 25% AND Market Cap > $10B".

**Why it matters:** You have the backend screener infrastructure (`screener_service.py`) but zero UI for custom queries — it only shows predefined screens.

### Backend: `backend/app/routers/screener_router.py` [NEW]

```python
POST /api/screener/custom
{
  "filters": [
    {"field": "peratio.lasttwelvemonths", "op": "lte", "value": 20},
    {"field": "epsgrowth.annual", "op": "gte", "value": 0.25}
  ],
  "sort_field": "percentchange",
  "size": 50
}
```

```python
# Translates to:
query = EquityQuery("and", [
    EquityQuery("lte", ["peratio.lasttwelvemonths", 20]),
    EquityQuery("gte", ["epsgrowth.annual", 0.25])
])
results = yf.screen(query, sortField="percentchange", size=50)
```

```
GET /api/screener/presets   → List of built-in presets
GET /api/screener/fields    → Available filter fields with type metadata
```

### Frontend: `frontend/src/components/Screener/StockScreener.jsx` [NEW]
```
Left panel:   Filter builder (add/remove conditions, field selector, operator, value)
Right panel:  Live results table with sparklines
Top bar:      Preset selector (aggressive_small_caps, growth_technology, etc.)
Export:       Copy tickers to watchlist button
```

---

## Feature 3 — EPS & Revenue Estimates + Earnings Momentum Tab 🔥 HIGH PRIORITY

**What it does:** Exposes the yfinance earnings estimates data (which is fully available but not wired up) — EPS estimates by quarter, revenue estimates, EPS revisions, EPS trend (7/30/60/90 day), and growth estimates.

**Why it matters:** This is one of the richest datasets in yfinance and currently **completely absent** from the UI despite being used heavily by analysts.

### Backend: Extend `yfinance_service.py` → `get_ticker_estimates()`

```python
def get_ticker_estimates(symbol: str) -> Dict[str, Any]:
    t = yf.Ticker(symbol)
    return {
        "earnings_estimate": sanitize_for_json(t.earnings_estimate),
        "revenue_estimate":  sanitize_for_json(t.revenue_estimate),
        "eps_trend":         sanitize_for_json(t.eps_trend),
        "eps_revisions":     sanitize_for_json(t.eps_revisions),
        "growth_estimates":  sanitize_for_json(t.growth_estimates),
    }
```

### Backend: New route in `ticker_router.py`
```
GET /api/ticker/{symbol}/estimates
```

### Frontend: New tab in Stock Studio
```
"Estimates" tab (between Analysts and News)
Shows: EPS estimate table per quarter, Revenue estimate table,
       EPS revision heatmap (up vs down 7/30/60/90d),
       Growth estimate comparison (stock vs sector vs S&P)
```

---

## Feature 4 — Relative Strength & Multi-Stock Comparison 🔥 MEDIUM-HIGH

**What it does:**
1. **Relative Strength Panel**: In the chart view, overlay the stock's % return vs S&P 500 / sector ETF to show when a stock is leading or lagging the market.
2. **Compare Mode**: Allow adding 2–4 tickers to overlay normalized % returns on a single chart.

### Backend: Extend `yfinance_service.py` → `get_relative_strength()`

```python
def get_relative_strength(symbol: str, benchmark: str = "SPY", period: str = "6mo") -> Dict:
    # Uses yf.download([symbol, benchmark], period=period, interval="1d")
    # Calculates:
    #   - stock_return_series: (price / price[0] - 1) × 100
    #   - benchmark_return_series: same for benchmark
    #   - relative_strength: stock_return - benchmark_return
    #   - rs_score: current relative strength vs 52-week range
```

### Frontend: Extend `TradingChart.jsx`
```
"Compare" button in chart toolbar → opens symbol search
Normalized % return overlay (rebased to 0%)
Relative strength panel below main chart (existing sub-chart area)
Color-coded: green when outperforming, red when underperforming
```

---

## Feature 5 — Watchlist → Portfolio Tracker Upgrade 🔥 MEDIUM

**What it does:** Upgrades the existing `WatchlistSidebar` from a simple symbol list to a proper **Portfolio Tracker** with:
- Position entry (buy price, quantity, date)
- Real-time unrealized P&L with live price updates (already streaming!)
- Total portfolio value, day P&L, total return
- Allocation pie chart

**Why it matters:** The live WebSocket infrastructure is already in place — it just streams prices that disappear into nowhere for portfolio tracking.

### Frontend: Extend `WatchlistSidebar.jsx`

```diff
// Current: just symbol list
- const [watchlist, setWatchlist] = useState(['AAPL', 'NVDA', ...])

// New: positions with cost basis
+ const [positions, setPositions] = useState([
+   { symbol: 'AAPL', qty: 10, avgCost: 180.50, addedAt: '2024-01-15' }
+ ])

// New: portfolio metrics using live prices
+ const portfolioValue = positions.reduce((sum, pos) => {
+   const livePrice = livePrices[pos.symbol] || pos.avgCost
+   return sum + (livePrice * pos.qty)
+ }, 0)
```

### Data persistence: `localStorage` with JSON serialization (no backend changes needed)

---

## Feature 6 — ESG / Sustainability Tab 🟡 MEDIUM

**What it does:** Adds a new "ESG" tab to the Stock Studio using `stock.sustainability` from yfinance, showing environmental, social, governance scores, controversy scores, and peer comparison.

**Why it matters:** Increasingly requested by institutional and retail investors for screening.

### Backend: Extend `yfinance_service.py` → `get_ticker_esg()`

```python
def get_ticker_esg(symbol: str) -> Dict[str, Any]:
    t = yf.Ticker(symbol)
    sust = getattr(t, 'sustainability', None)
    return {
        "symbol": symbol,
        "esg_scores": sanitize_for_json(sust) if sust is not None else {},
        "has_esg": sust is not None and not (hasattr(sust, 'empty') and sust.empty)
    }
```

### Frontend: New tab in Stock Studio (after HoldersTab)
```
Radial/gauge charts for E/S/G individual scores
Controversy level badge
ESG vs sector average comparison bar
```

---

## Feature 7 — Options Greeks & Max Pain Calculator 🟡 MEDIUM

**What it does:** Adds computed options analytics on top of the existing option chain data:
- **Max Pain**: the strike price at which option buyers lose the most (calculated from open interest)
- **IV Skew**: ATM vs OTM IV comparison chart
- **Put/Call Ratio trend**: P/C ratio over time across expirations
- **Gamma exposure**: approximate dealer gamma by strike

**Why it matters:** You already have the full option chain data — these analytics are pure computation on existing data with no new API calls.

### Backend: New `options_analytics.py` utility

```python
def compute_max_pain(calls: List[Dict], puts: List[Dict], strikes: List[float]) -> Dict:
    """
    Max Pain = strike where total dollar loss to option buyers is minimized.
    For each strike S:
      call_loss = Σ (call OI × max(0, S - strike))
      put_loss  = Σ (put OI × max(0, strike - S))
      total     = call_loss + put_loss
    Max pain = strike with minimum total.
    """
```

### Frontend: Extend `OptionsTab.jsx`
```
New "Analytics" sub-panel below the chain table:
  - Max Pain strike line on OI chart
  - IV surface/skew chart (strike vs IV for calls and puts)
  - P/C ratio gauge
```

---

## 🗑️ Files to Clean Up / Refactor

### [DELETE] `c:\Users\venka\Trading\test.py`
### [DELETE] `c:\Users\venka\Trading\test1.py`
### [DELETE] `c:\Users\venka\Trading\WorkAround\` (entire directory if it's scratch)

### [NEW] `backend/app/utils.py` — Shared utilities
```diff
+ def clean_val(v): ...          # Moved from 3 separate files
+ def sanitize_for_json(obj): ... # Single canonical source
+ def df_to_json_records(df): ...
```

### [MODIFY] `backend/app/services/screener_service.py`
```diff
- # Estimate advance/decline distribution per sector for clean mini-bar rendering
- gainers_est = 65 if chg_pct > 0.5 else 55 if chg_pct > 0 else 40 if chg_pct > -0.5 else 25
- losers_est = 100 - gainers_est
+ # Fetch real advance/decline from yf.Sector() API
+ sector_obj = yf.Sector(cfg["yfinance_sector"])
+ real_advance = sector_obj.overview.get("advancers", None)
```

---

## Implementation Order (Recommended)

```mermaid
graph TD
    A[Phase 1 — Cleanup & Refactor] --> B[Phase 2 — EPS Estimates Tab]
    B --> C[Phase 3 — Custom Screener UI]
    C --> D[Phase 4 — Morning Scanner]
    D --> E[Phase 5 — Portfolio Tracker]
    E --> F[Phase 6 — Relative Strength]
    F --> G[Phase 7 — ESG Tab]
    G --> H[Phase 8 — Options Analytics]
```

| Phase | Effort | Value |
|-------|--------|-------|
| 1. Cleanup/Refactor | 1–2h | Codebase health |
| 2. EPS Estimates Tab | 2–3h | ⭐⭐⭐⭐⭐ High |
| 3. Custom Screener UI | 4–6h | ⭐⭐⭐⭐⭐ High |
| 4. Morning Scanner | 5–8h | ⭐⭐⭐⭐⭐ High |
| 5. Portfolio Tracker | 3–4h | ⭐⭐⭐⭐ High |
| 6. Relative Strength | 3–4h | ⭐⭐⭐⭐ High |
| 7. ESG Tab | 2–3h | ⭐⭐⭐ Medium |
| 8. Options Analytics | 3–5h | ⭐⭐⭐⭐ High |

---

## Open Questions

> [!IMPORTANT]
> **Q1: Intraday Scanner — US stocks or Indian (NSE/BSE)?**
> Your Gemini conversation references Indian options/NSE specifically. If NSE, yfinance has limited intraday reliability for Indian tickers — we'd need to scope this carefully or use `.NS` suffix stocks.

> [!IMPORTANT]
> **Q2: Portfolio Tracker — localStorage only or DB-backed?**
> LocalStorage is simple and instant (no backend work). DB-backed allows multi-device sync but needs auth. Which do you prefer?

> [!IMPORTANT]
> **Q3: Screener — should it filter from your local SQLite DB first, or go directly to yfinance?**
> Local DB is faster but limited to your pre-loaded universe. yfinance `EquityQuery` can screen the full US market.

> [!WARNING]
> **Q4: Which features should we implement FIRST?** The plan above is ordered by my recommendation, but you should decide priority. Would you like to start with the **EPS Estimates** tab (easiest, highest data value), the **Morning Scanner** (most impactful for trading), or the **Custom Screener** (broadest utility)?

---

## Verification Plan

### Automated Tests
```bash
# After each backend addition, verify endpoint works:
curl http://127.0.0.1:8000/api/ticker/AAPL/estimates
curl http://127.0.0.1:8000/api/scanner/morning
curl -X POST http://127.0.0.1:8000/api/screener/custom -d '{"filters": [...]}'
```

### Manual Verification
- Navigate to each new tab/view in the frontend
- Confirm data loads without console errors
- Verify charts render correctly with real data
- Test with known tickers (AAPL, NVDA, SPY)
- Test error states (invalid ticker, no options, no ESG data)

---

## Architecture After All Features

```
TRADING DASHBOARD
│
├── Stock Studio (ticker view)
│   ├── Overview (✅ exists)
│   ├── Chart (✅ exists + Compare Mode NEW)
│   ├── Options (✅ exists + Max Pain/IV Skew NEW)
│   ├── Estimates (📋 NEW — EPS/Revenue/Revisions)
│   ├── Financials (✅ exists)
│   ├── Analysts (✅ exists)
│   ├── Holders (✅ exists)
│   ├── ESG (📋 NEW)
│   └── News (✅ exists)
│
├── Indices Hub (✅ exists)
│
├── Morning Scanner (📋 NEW)
│   ├── RVOL Breakouts
│   ├── Gap Scanners
│   └── Momentum Rankings
│
├── Stock Screener (📋 NEW)
│   ├── Custom Filter Builder
│   └── Preset Screens
│
├── Market Universe (✅ exists)
│
├── Investors Hub (✅ exists)
│
├── Portfolio Tracker (📋 UPGRADE from Watchlist)
│   ├── Positions + P&L
│   └── Allocation view
│
└── Market Calendar (✅ exists)
```

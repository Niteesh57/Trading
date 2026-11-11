# Implementation Plan: Trading Platform Feature Enhancement & Architecture Roadmap

## Goal Description
Build the next major evolution of the Advanced Formula Trading Platform. This plan updates the previous feature plan by:
1. **Acknowledging Completed Work**: Formally integrating the completed **1-Minute Timeframe**, **Multi-Resolution Engine (1s to 1W)**, **All Candle Varieties** (Heikin-Ashi, Hollow, OHLC, Line, Area, Baseline), **Live WebSocket Aggregator**, and existing **Options Max Pain & Wall Analytics**.
2. **Preserving Critical Code**: Explicitly retaining `WorkAround/`, `test.py`, and `test1.py` in the local codebase (scratch scrapers, sync pipelines, and diagnostic tools) as instructed by the user, while making Git tracking optional.
3. **Phased Implementation of High-Value Features**:
   - **Feature 1**: Morning Intraday Momentum Scanner (Top gappers, RVOL, VWAP, ORB breakouts).
   - **Feature 2**: Custom Stock Screener UI (Visual drag-and-drop / filter builder using `yf.screen()` and `EquityQuery`).
   - **Feature 3**: EPS & Revenue Estimates Tab (Analyst quarterly estimates, revisions heatmap, growth trends).
   - **Feature 4**: Relative Strength & Multi-Stock Compare (Overlay 2–4 peers and benchmark % returns on chart).
   - **Feature 5**: Portfolio Tracker & Watchlist Upgrade (Positions, cost basis, real-time unrealized P&L via WebSocket).
   - **Feature 6**: ESG / Sustainability Tab (Environmental, Social, Governance risk scores and controversy level).
   - **Feature 7**: Shared Architecture Utilities (`utils.py` consolidation for `clean_val` and `sanitize_for_json`).

---

## User Review Required

> [!IMPORTANT]
> **Preservation of `WorkAround/` and `test.py` / `test1.py`**:
> As instructed, `WorkAround/` (containing database scrapers, sync pipelines, and `trading.db`) and root test files (`test.py`, `test1.py`) **will NOT be deleted or modified**. They remain intact in the local project directory. In `.gitignore`, `test*` is already ignored, ensuring local debug scripts do not pollute version control.

> [!IMPORTANT]
> **Implementation Priority Order**:
> We recommend tackling the remaining features in the following order:
> 1. **Phase 1: EPS & Revenue Estimates Tab** (Fastest high-value data addition — yfinance data is rich and ready).
> 2. **Phase 2: Morning Intraday Momentum Scanner** (High trading value — directly leverages newly built 1m bars and WebSocket engine).
> 3. **Phase 3: Custom Stock Screener UI** (Expands universe discovery with interactive multi-filter queries).
> 4. **Phase 4: Multi-Stock Compare & Relative Strength** (Adds comparative intelligence to `TradingChart.jsx`).
> 5. **Phase 5: Portfolio Tracker & Watchlist Upgrade** (Real-time P&L tracking from streaming ticks).
> 6. **Phase 6: ESG / Sustainability Tab** (Corporate governance and sustainability ratings).
> 7. **Phase 7: Codebase Utilities Consolidation** (Refactoring `clean_val` / `sanitize_for_json` into `backend/app/utils.py`).

---

## 🗺️ Current Platform Status & Audit

| Feature Area | Status in Codebase | Quality / Notes |
| :--- | :--- | :--- |
| **Price Charts & Timeframes** | ✅ **COMPLETE** | 1s, 2s, 3s, 5s, 15s, 30s, 1m, 2m, 3m, 5m, 15m, 30m, 1h, 4h, 1D, 1W with native & aggregated streaming |
| **Candle Varieties** | ✅ **COMPLETE** | Solid Candles, Hollow, Heikin-Ashi, OHLC Bars, Line, Area, Baseline |
| **Technical Indicators** | ✅ **COMPLETE** | 80+ indicators with dynamic oscillator sub-panes |
| **Options Analytics** | ✅ **PARTIALLY COMPLETE** | Full chain, IV, OI, Calls vs Puts, Max Pain target & Institutional Walls already in `OptionsGraphs.jsx` |
| **Financial Statements** | ✅ **COMPLETE** | Income, Balance Sheet, Cash Flow (Annual & Quarterly) |
| **Analysts & Targets** | ✅ **COMPLETE** | Price targets, recommendation trends, upgrades/downgrades |
| **Holders & Insiders** | ✅ **COMPLETE** | Institutional holders, insider transactions, major holders |
| **Indices & Universe Hub** | ✅ **COMPLETE** | SP500, NASDAQ100, DJIA, SP400, SP600, Market Cap Tiers |
| **Market Calendar** | ✅ **COMPLETE** | Earnings, IPOs, splits, economic events |
| **Investors Hub** | ✅ **COMPLETE** | Institutional profiles, portfolios, 13F filings |
| **Live WebSocket Streaming** | ✅ **COMPLETE** | Real-time quote ticks & bar updates via TradingView protocol |
| **Morning Intraday Scanner** | ❌ **PLANNED** | High priority: RVOL, gap %, VWAP position, ORB breakout |
| **Custom Stock Screener UI** | ❌ **PLANNED** | High priority: Visual filter builder with `yf.screen()` / `EquityQuery` |
| **EPS & Revenue Estimates** | ❌ **PLANNED** | High priority: Forward EPS/Rev estimates, revisions, trend |
| **Compare Mode / Relative Strength** | ❌ **PLANNED** | Medium-high priority: Multi-symbol overlay and RS vs SPY |
| **Portfolio Tracker** | ❌ **PLANNED** | Medium priority: Positions, avg cost, real-time P&L |
| **ESG / Sustainability Tab** | ❌ **PLANNED** | Medium priority: E/S/G risk breakdown, controversy level |

---

## Architecture Flow

```mermaid
flowchart TD
    subgraph Data Sources
        YF[Yahoo Finance API / yfinance]
        TV[TradingView WebSocket Stream]
        LDB[(SQLite / Azure SQL Database)]
    end

    subgraph Backend Services
        HistSvc[yfinance_service.py: History & Fundamentals]
        LiveSvc[live_market_service.py: 1m & Sub-Minute Ticks]
        ScanSvc[NEW: scanner_service.py: RVOL, Gap, VWAP, ORB]
        ScreenSvc[screener_service.py: Custom EquityQuery Screener]
        Utils[NEW: utils.py: Cleaners & Sanitizers]
    end

    subgraph API Routers
        TickerRtr[ticker_router.py: Estimates & ESG Endpoints]
        ScanRtr[NEW: scanner_router.py: Intraday Scanner Endpoints]
        ScreenRtr[NEW: screener_router.py: Custom Screen Endpoints]
        WSRtr[websocket_router.py: Real-Time Broadcast]
    end

    subgraph Frontend Components
        AppNav[App.jsx: Navigation Dock & State]
        Chart[TradingChart.jsx: 1m/Seconds + Compare Mode + RS]
        ScannerView[NEW: MorningScanner.jsx: Intraday Momentum]
        ScreenerView[NEW: StockScreener.jsx: Visual Query Builder]
        EstTab[NEW: EstimatesTab.jsx: EPS/Rev Estimates & Revisions]
        ESGTab[NEW: ESGTab.jsx: Sustainability Ratings]
        PortSidebar[WatchlistSidebar.jsx: Positions & Live P&L]
    end

    YF --> HistSvc
    YF --> ScanSvc
    YF --> ScreenSvc
    TV --> LiveSvc
    LDB --> HistSvc
    LDB --> ScanSvc

    HistSvc --> TickerRtr
    ScanSvc --> ScanRtr
    ScreenSvc --> ScreenRtr
    LiveSvc --> WSRtr

    TickerRtr --> EstTab
    TickerRtr --> ESGTab
    ScanRtr --> ScannerView
    ScreenRtr --> ScreenerView
    WSRtr --> Chart
    WSRtr --> PortSidebar
    HistSvc --> Chart
    AppNav --> ScannerView
    AppNav --> ScreenerView
    AppNav --> EstTab
    AppNav --> ESGTab
```

---

## Proposed Changes (By Feature Area)

---

### Feature 1: Morning Intraday Momentum Scanner 🔥 HIGH PRIORITY

**Goal**: Calculate and deliver an actionable intraday watchlist ranked by momentum score every trading morning using 1-minute candles and real-time tick volume.

#### [NEW] [backend/app/services/scanner_service.py](file:///c:/Users/venka/Trading/backend/app/services/scanner_service.py)
* Universe selection: Top active US stocks from benchmark universe (`SP500` + `NASDAQ100` + most active liquid stocks).
* Metrics calculated:
  - **Gap %**: `(today_open - prev_close) / prev_close * 100`
  - **RVOL (Relative Volume)**: `today_cumulative_volume / (20d_avg_volume_at_current_time)`
  - **VWAP Position**: `(current_price - vwap) / vwap * 100` where $\text{VWAP} = \frac{\sum (P \times V)}{\sum V}$
  - **Opening Range Breakout (ORB)**: Detects whether price is breaking above the high of the first 15m/30m of trading.
  - **Relative Strength**: Stock session % return minus SPY session % return.
  - **Composite Score (1–10)**: Weighted normalization of RVOL (30%), Gap% (25%), VWAP status (20%), and ORB breakout status (25%).

#### [NEW] [backend/app/routers/scanner_router.py](file:///c:/Users/venka/Trading/backend/app/routers/scanner_router.py)
* `GET /api/scanner/morning`: Returns top 20 momentum-ranked stocks with full metric breakdown.
* `GET /api/scanner/rvol`: Filtered by `rvol >= 2.0` (unusual institutional accumulation).
* `GET /api/scanner/breakouts`: Filtered by active ORB high breakouts.

#### [NEW] [frontend/src/components/Scanner/MorningScanner.jsx](file:///c:/Users/venka/Trading/frontend/src/components/Scanner/MorningScanner.jsx)
* Tactile iOS glass scanner interface with:
  - KPI Stat Bar: "Top Gapper", "Highest RVOL Leader", "Active Breakouts Count".
  - Filter chips: All Momentum, RVOL > 2x, Gap Up > 3%, ORB Breakouts.
  - Stock cards and data table with animated momentum score badges (1–10 color graded).
  - One-click navigation to open any ticker in Stock Studio.

---

### Feature 2: Custom Stock Screener UI 🔥 HIGH PRIORITY

**Goal**: Enable users to visually build custom queries (e.g. `P/E < 25 AND Revenue Growth > 20% AND Market Cap > $10B`) using `yfinance.EquityQuery`.

#### [NEW] [backend/app/routers/screener_router.py](file:///c:/Users/venka/Trading/backend/app/routers/screener_router.py)
* `POST /api/screener/custom`: Accepts filter array and converts into nested `EquityQuery`:
  ```json
  {
    "filters": [
      { "field": "peratio.lasttwelvemonths", "op": "lte", "value": 25 },
      { "field": "epsgrowth.annual", "op": "gte", "value": 0.20 },
      { "field": "marketcap", "op": "gte", "value": 10000000000 }
    ],
    "sort_field": "percentchange",
    "sort_order": "desc",
    "size": 50
  }
  ```
* `GET /api/screener/presets`: Built-in presets ("High Growth Tech", "Deep Value Multiples", "Dividend Aristocrats", "Small-Cap Momentum").
* `GET /api/screener/fields`: Metadata list of screenable fields with human labels, types, and supported operators.

#### [NEW] [frontend/src/components/Screener/StockScreener.jsx](file:///c:/Users/venka/Trading/frontend/src/components/Screener/StockScreener.jsx)
* Split-view layout:
  - **Left Panel (Filter Builder)**: Add/remove filter rules, select field, comparison operator (`<`, `<=`, `=`, `>=`, `>`), and threshold value.
  - **Presets Bar**: One-click quick load of preset strategies.
  - **Right Panel (Results Table)**: Responsive glass table showing Symbol, Name, Price, % Change, Market Cap, P/E, Rev Growth, and quick links.
  - **Export / Watchlist Button**: Add screened tickers directly to portfolio watchlist.

---

### Feature 3: EPS & Revenue Estimates Tab 🔥 HIGH PRIORITY

**Goal**: Expose yfinance's forward analyst estimates data, including quarterly earnings estimates, revenue targets, EPS revisions, and growth forecasts.

#### [MODIFY] [backend/app/services/yfinance_service.py](file:///c:/Users/venka/Trading/backend/app/services/yfinance_service.py)
* Implement `get_ticker_estimates(symbol: str) -> Dict[str, Any]`:
  ```python
  def get_ticker_estimates(symbol: str) -> Dict[str, Any]:
      sym = symbol.strip().upper()
      t = yf.Ticker(sym)
      return {
          "symbol": sym,
          "earnings_estimate": sanitize_for_json(getattr(t, "earnings_estimate", None)),
          "revenue_estimate": sanitize_for_json(getattr(t, "revenue_estimate", None)),
          "eps_trend": sanitize_for_json(getattr(t, "eps_trend", None)),
          "eps_revisions": sanitize_for_json(getattr(t, "eps_revisions", None)),
          "growth_estimates": sanitize_for_json(getattr(t, "growth_estimates", None)),
      }
  ```

#### [MODIFY] [backend/app/routers/ticker_router.py](file:///c:/Users/venka/Trading/backend/app/routers/ticker_router.py)
* Add `GET /api/ticker/{symbol}/estimates` endpoint with caching.

#### [NEW] [frontend/src/components/Tabs/EstimatesTab.jsx](file:///c:/Users/venka/Trading/frontend/src/components/Tabs/EstimatesTab.jsx)
* Integrated into Stock Studio navigation strip.
* Includes:
  1. **Quarterly EPS Estimate Cards**: Average estimate, Low/High spread, Year-ago EPS, Projected EPS growth.
  2. **Revenue Estimate Breakdown**: Average estimate, Sales growth %, Low/High range.
  3. **EPS Trend & Revision Heatmap**: 7-day, 30-day, 60-day, and 90-day revisions showing upward vs downward analyst revisions.
  4. **Growth vs Benchmark Radar/Bar**: Compare stock growth estimates against Industry, Sector, and S&P 500 averages.

---

### Feature 4: Relative Strength & Multi-Stock Compare 🔥 MEDIUM-HIGH

**Goal**: Allow comparing 2–4 symbols on the same chart (normalized % return) and viewing a dedicated Relative Strength indicator panel against a benchmark (SPY).

#### [MODIFY] [backend/app/services/yfinance_service.py](file:///c:/Users/venka/Trading/backend/app/services/yfinance_service.py)
* Add `get_relative_strength(symbol: str, benchmark: str = "SPY", period: str = "6mo")`:
  - Fetches both series, computes $(P_t / P_0 - 1) \times 100$, returns normalized series and spread ($Return_{stock} - Return_{benchmark}$).

#### [MODIFY] [frontend/src/components/TradingChart.jsx](file:///c:/Users/venka/Trading/frontend/src/components/TradingChart.jsx)
* Add "Compare" search button in the chart toolbar.
* Add support for multi-symbol overlay series with distinct neon glass colorings.
* Add sub-pane for Relative Strength (colored green when outperforming benchmark, red when lagging).

---

### Feature 5: Portfolio Tracker & Watchlist Upgrade 🔥 MEDIUM

**Goal**: Transform `WatchlistSidebar` into a dual-mode **Watchlist & Live Portfolio Tracker**.

#### [MODIFY] [frontend/src/components/WatchlistSidebar.jsx](file:///c:/Users/venka/Trading/frontend/src/components/WatchlistSidebar.jsx)
* Add a 4th mode in the sidebar dock: **Portfolio** (alongside Indices, Tiers, Investors).
* Users can add positions with:
  - Ticker Symbol
  - Share Quantity
  - Average Cost Basis ($)
* **Real-Time P&L Engine**:
  - Connects to incoming WebSocket ticks (`latestTick` via `liveSocket.js`).
  - Computes:
    - Current Position Value: `shares * live_price`
    - Unrealized Gain/Loss: `(live_price - avg_cost) * shares`
    - Unrealized Return %: `((live_price - avg_cost) / avg_cost) * 100`
    - Portfolio Total Value, Day Gain/Loss $, Total Unrealized P&L $.
* Persisted in `localStorage` (`quantpulse_portfolio_positions`).

---

### Feature 6: ESG / Sustainability Tab 🟡 MEDIUM

**Goal**: Expose corporate ESG risk metrics from yfinance.

#### [MODIFY] [backend/app/services/yfinance_service.py](file:///c:/Users/venka/Trading/backend/app/services/yfinance_service.py)
* Add `get_ticker_esg(symbol: str)` using `t.sustainability`.

#### [MODIFY] [backend/app/routers/ticker_router.py](file:///c:/Users/venka/Trading/backend/app/routers/ticker_router.py)
* Add `GET /api/ticker/{symbol}/esg`.

#### [NEW] [frontend/src/components/Tabs/ESGTab.jsx](file:///c:/Users/venka/Trading/frontend/src/components/Tabs/ESGTab.jsx)
* Total ESG Risk Score gauge (Negligible 0–10, Low 10–20, Medium 20–30, High 30–40, Severe 40+).
* Individual risk bars for Environmental, Social, and Governance scores.
* Controversy Rating badge (1 to 5) with flagged controversy topics.

---

### Feature 7: Codebase Health & Shared Utilities 🧹

**Goal**: Centralize duplicate helper functions and eliminate fake simulated data **WITHOUT deleting any existing scripts or directories**.

#### [NEW] [backend/app/utils.py](file:///c:/Users/venka/Trading/backend/app/utils.py)
* Canonical `clean_val(v)` and `sanitize_for_json(obj)` utilities.
* Exported and shared across `yfinance_service.py`, `technical_analysis.py`, `calendar_service.py`, and `screener_service.py`.

#### [MODIFY] [backend/app/services/screener_service.py](file:///c:/Users/venka/Trading/backend/app/services/screener_service.py)
* Replace hardcoded/estimated gainers (`gainers_est = 65 if chg_pct > 0.5...`) with real advance/decline values from `yf.Sector()`.

> [!NOTE]
> `WorkAround/` and `test.py` / `test1.py` will remain completely intact in the repository.

---

## Complete Target Platform Navigation Structure

```
ADVANCED FORMULA TRADING INTELLIGENCE
│
├── Stock Studio (Ticker View)
│   ├── Overview & Technicals (✅)
│   ├── Options Chain & AI Analyzer (✅ includes Max Pain & Walls)
│   ├── Financial Statements (✅)
│   ├── Analysts & Price Targets (✅)
│   ├── Estimates & Revisions (📋 Feature 3 — NEW)
│   ├── News & Media (✅)
│   ├── Holders & Insiders (✅)
│   └── ESG & Sustainability (📋 Feature 6 — NEW)
│
├── Interactive Trading Chart
│   ├── Multi-Resolution Engine: 1s, 2s, 3s, 5s, 15s, 30s, 1m, 2m, 3m, 5m, 15m, 30m, 1h, 4h, 1D, 1W (✅)
│   ├── Candle Varieties: Solid, Hollow, Heikin-Ashi, OHLC, Line, Area, Baseline (✅)
│   ├── 80+ Technical Indicators & Oscillators (✅)
│   └── Multi-Stock Compare & Relative Strength (📋 Feature 4 — NEW)
│
├── Indices Hub & Sector Breadth (✅)
│
├── Morning Intraday Momentum Scanner (📋 Feature 1 — NEW)
│   ├── Top Momentum Rankers (1–10 Score)
│   ├── RVOL Surge Alerts (>2x)
│   └── Opening Range Breakouts (ORB)
│
├── Custom Stock Screener (📋 Feature 2 — NEW)
│   ├── Drag-and-Drop / Multi-Condition Filter Builder
│   └── Strategy Presets
│
├── Market Universe & Benchmark Tiers (✅)
│
├── Investors & Institutional Profiles Hub (✅)
│
├── Live Portfolio Tracker & Watchlist (📋 Feature 5 — UPGRADE)
│   ├── Cost Basis & Position Entry
│   └── Real-Time Unrealized P&L via WebSocket
│
└── Market Calendar (✅ Earnings, IPOs, Splits, Economic Events)
```

---

## Verification Plan

### Automated Verification
```bash
# 1. Verify Backend syntax and imports across all routers
python -c "from backend.app.main import app; print('FastAPI app initialized successfully')"

# 2. Verify Estimates endpoint
curl -s http://127.0.0.1:8000/api/ticker/AAPL/estimates | grep -q "earnings_estimate"

# 3. Verify Morning Scanner endpoint
curl -s http://127.0.0.1:8000/api/scanner/morning | grep -q "momentum_score"

# 4. Verify Frontend build passes without errors
cd frontend && npm run build
```

### Manual Verification
1. **Timeframe & Candles (Completed)**:
   - Verify `1m`, `3s`, and other intervals switch cleanly.
   - Verify all 7 candle varieties display without chart unmounting.
2. **Estimates Tab**:
   - Open `AAPL` or `NVDA` in Stock Studio.
   - Click "Estimates" tab: verify quarterly EPS and Revenue consensus tables render with revision history.
3. **Morning Scanner**:
   - Navigate to Morning Scanner from navigation dock.
   - Verify ranked cards show Gap%, RVOL, and VWAP position with live price tick updates.
4. **Custom Screener**:
   - Build a custom query (e.g. `P/E <= 25` and `Market Cap >= $10B`).
   - Verify results table populates with matching tickers.
5. **Compare Mode**:
   - In `TradingChart.jsx`, open Compare and add `MSFT` to an `AAPL` chart.
   - Verify both percentage return series overlay seamlessly.
6. **Portfolio Tracker**:
   - Enter a test position (`AAPL`, 10 shares @ $220.00).
   - Verify live unrealized P&L updates in real-time as WebSocket ticks arrive.

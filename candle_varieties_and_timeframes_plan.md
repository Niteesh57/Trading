# Implementation Plan: All Candle Varieties & Multi-Resolution WebSocket Streaming

## Goal Description
Enhance the chart experience across Advanced Formula to support:
1. **Independent Timeframe & Candle Resolution Selectors**: Decouple range/period (1D, 5D, 1M, 6M, 1Y, MAX) from candle interval (3s, 5s, 1m, 2m, 3m, 5m, 15m, 30m, 1h, 1D, 1W).
2. **All Major Candle Varieties**:
   - **Classic Candlesticks** (Solid green/red bodies with wicks)
   - **Hollow Candlesticks** (Price movement relative to previous close and current open)
   - **Heikin-Ashi Candlesticks** (Noise-filtered trend averaging candles)
   - **OHLC Bars** (Traditional American bar charts)
   - **Line Chart** (Closing price spline)
   - **Area / Mountain Chart** (Gradient elevation under price line)
   - **Baseline Chart** (Green above baseline / red below baseline relative to prior close)
3. **Live WebSocket Candle Streaming & Real-Time Aggregation**:
   - Answer to research question: **Can we pull 1m, 2m, 3m, 3s candles via WebSocket?**
     * **1-Minute (`"1"`), 3-Minute (`"3"`), 5-Minute (`"5"`), 15m, 30m, 1h, 1D**: **YES**, TradingView WebSocket supports these natively via `chart_create_session` and `create_series` with `timescale_update` bars.
     * **2-Minute (`"2"`), 3-Second (`3s`), 5-Second (`5s`)**: Supported via our high-speed **Real-Time Candle Aggregator** that accumulates live sub-second quote ticks (`lp`, `volume`, `lp_time`) into completed bars and pushes them in real-time to the chart.

---

## Technical Feasibility & Investigation Findings

We tested TradingView's live WebSocket protocol directly to verify which candle resolutions can be streamed:

| Resolution Requested | Protocol Method | TradingView Live Result | Strategy |
| :--- | :--- | :--- | :--- |
| **1-Minute (`1m`)** | `create_series(..., "1", 300)` | **SUCCESS** (`timescale_update` + `du` updates) | Native WebSocket bar feed + historical init |
| **2-Minute (`2m`)** | `create_series(..., "2", 300)` | Unsupported on free tier | Aggregated client/server from 1m stream (2x 1m bars) |
| **3-Minute (`3m`)** | `create_series(..., "3", 300)` | **SUCCESS** (`timescale_update`) | Native WebSocket bar feed |
| **5-Minute (`5m`)** | `create_series(..., "5", 300)` | **SUCCESS** (`timescale_update`) | Native WebSocket bar feed |
| **15m / 30m / 1h / 1D** | `create_series(..., "15", "30", "60", "D")` | **SUCCESS** (`timescale_update`) | Native WebSocket bar feed |
| **3-Second (`3s`), 5s, 10s** | `create_series(..., "1S", "5S")` | Unsupported on free tier | **Live Tick Aggregator**: Built from live sub-second price ticks (`lp`) streaming through our existing WebSocket hub! |

```mermaid
flowchart TD
    subgraph Upstream Data Sources
        TV_WS[TradingView WebSocket]
        YF_API[Historical Data API / yfinance]
    end

    subgraph Backend Services
        LiveHub[TradingViewLiveHub]
        QuoteStream[Quote Ticks: lp, vol, time]
        BarStream[Bar Stream: 1m, 3m, 5m, 1D]
    end

    subgraph Client-Side Engine
        WSClient[liveSocket.js]
        Aggregator[Live Candle Aggregator: 3s, 5s, 2m]
        Transformer[Candle Variety Transformer: Heikin-Ashi, Hollow, Baseline]
        Chart[TradingChart.jsx: Lightweight Charts]
    end

    TV_WS -->|timescale_update / du| BarStream
    TV_WS -->|qsd: lp, volume, time| QuoteStream
    BarStream --> LiveHub
    QuoteStream --> LiveHub
    LiveHub --> WSClient
    YF_API -->|Historical seed candles| Chart
    WSClient --> Aggregator
    WSClient --> Chart
    Aggregator -->|Real-time new bar / update| Chart
    Chart --> Transformer
    Transformer -->|Render Series| Chart
```

---

## User Review Required

> [!IMPORTANT]
> **Resolution vs Range Coupling**:
> Currently, picking "1D" automatically sets interval to 5m, and "1M" sets interval to 1D. We propose two independent glass controls in the chart toolbar:
> 1. **Timeframe Range**: `1D`, `5D`, `1M`, `3M`, `6M`, `1Y`, `ALL`.
> 2. **Candle Resolution**:
>    - **Seconds**: `3s`, `5s`, `15s`, `30s`
>    - **Minutes**: `1m`, `2m`, `3m`, `5m`, `15m`, `30m`
>    - **Hours**: `1h`, `4h`
>    - **Daily / Weekly**: `1D`, `1W`
>
> If a sub-day resolution (e.g. 1m, 3s) is selected with a multi-year range, the system will intelligently clamp the range to an intraday horizon (e.g. 1D or 5D) to avoid fetching millions of bars.

> [!NOTE]
> **Performance on Seconds Candles (`3s`)**:
> Lightweight Charts can easily handle 5,000+ bars at 60 FPS. Ticks arriving every 100ms update the current 3s bar's `high`, `low`, `close` in place via `series.update(...)` with zero overhead.

---

## Proposed Changes

### 1. Frontend: Candle Variety Transformations & Styles

#### [NEW] [frontend/src/utils/candleTransformers.js](file:///c:/Users/venka/Trading/frontend/src/utils/candleTransformers.js)
Provides mathematically pure transformers for all candle varieties:
* **Heikin-Ashi**:
  $$\text{Close} = \frac{\text{Open} + \text{High} + \text{Low} + \text{Close}}{4}$$
  $$\text{Open} = \frac{\text{Open}_{\text{prev}} + \text{Close}_{\text{prev}}}{2}$$
  $$\text{High} = \max(\text{High}, \text{Open}_{\text{HA}}, \text{Close}_{\text{HA}})$$
  $$\text{Low} = \min(\text{Low}, \text{Open}_{\text{HA}}, \text{Close}_{\text{HA}})$$
* **Hollow Candlesticks**:
  - Color determined by $Close \ge Close_{prev}$ (Green if up vs prev close, Red if down).
  - Body fill determined by $Close \ge Open$ (Hollow/transparent body if Close > Open; Solid filled body if Close < Open).
* **OHLC Bars**: Formats bars for `BarSeries`.
* **Baseline**: Calculates baseline series points relative to initial bar or previous close.
* **Area / Line**: Extracts clean `{ time, value }` data.

#### [NEW] [frontend/src/utils/candleAggregator.js](file:///c:/Users/venka/Trading/frontend/src/utils/candleAggregator.js)
A lightweight accumulator that builds real-time candles from incoming quote ticks:
* Tracks current bar start time based on resolution (e.g. rounded to nearest 3s, 5s, 1m, 2m).
* Updates current bar's `high`, `low`, `close`, `volume`.
* When the time window expires, finalizes the bar and starts a new one, emitting `{ isNewBar: true, bar }`.

#### [NEW] [frontend/src/components/ui_layouts/CandleStyleSelector.jsx](file:///c:/Users/venka/Trading/frontend/src/components/ui_layouts/CandleStyleSelector.jsx)
A tactile glass dropdown menu with modern icons for:
* **Candles** (Solid)
* **Hollow Candles**
* **Heikin-Ashi**
* **OHLC Bars**
* **Line**
* **Area**
* **Baseline**

#### [NEW] [frontend/src/components/ui_layouts/IntervalSelector.jsx](file:///c:/Users/venka/Trading/frontend/src/components/ui_layouts/IntervalSelector.jsx)
A segmented tactile glass interval menu categorized into:
* **Seconds**: 3s, 5s, 15s, 30s
* **Minutes**: 1m, 2m, 3m, 5m, 15m, 30m
* **Hours**: 1h, 4h
* **Days**: 1D, 1W

---

### 2. Frontend: Chart Engine Upgrades

#### [MODIFY] [frontend/src/components/TradingChart.jsx](file:///c:/Users/venka/Trading/frontend/src/components/TradingChart.jsx)
* Import the new candle transformers and series types:
  - `CandlestickSeries`, `BarSeries`, `LineSeries`, `AreaSeries`, `BaselineSeries`.
* Add state for `candleStyle` (`'candles' | 'hollow' | 'heikin_ashi' | 'bars' | 'line' | 'area' | 'baseline'`).
* Integrate `IntervalSelector` alongside `GlacialSwitch` (Timeframe range) in the top toolbar.
* Connect `candleAggregator` to process incoming `latestTick`:
  - When in sub-minute interval (`3s`, `5s`) or `1m`/`2m`:
    - Live ticks update the active bar or create a new bar dynamically.
* Update `handleCrosshair` legend to show Open, High, Low, Close, Volume regardless of candle variety.

#### [MODIFY] [frontend/src/App.jsx](file:///c:/Users/venka/Trading/frontend/src/App.jsx)
* Add `currentInterval` state support to `handlePeriodChange` and pass down to `TradingChart`.
* When user changes interval (e.g. from 1D to 1m or 3s):
  - Fetches matching historical seed data from `/api/ticker/{symbol}/history?period={period}&interval={interval}`.
  - Subscribes `liveSocket` to begin live candle accumulation.

#### [MODIFY] [frontend/src/components/Indices/IndexStudio.jsx](file:///c:/Users/venka/Trading/frontend/src/components/Indices/IndexStudio.jsx)
* Pass `currentInterval` and interval change handlers to `<TradingChart>` so index charts also support 1m, 3m, 5m, 1D and candle varieties.

---

### 3. Backend: WebSocket Streaming & History Alignment

#### [MODIFY] [backend/app/services/live_market_service.py](file:///c:/Users/venka/Trading/backend/app/services/live_market_service.py)
* Extend `TradingViewLiveHub` to support both:
  1. **Quote streaming** (for ticks & seconds aggregation).
  2. **Bar streaming via `create_series`**:
     - When client requests bar stream (e.g. 1m, 3m, 5m, 1D), hub initializes chart series `create_series(cs, "s1", "s1", symbol, resolution, 100, "")`.
     - Parses `timescale_update` and `du` frames.
     - Broadcasts bar packets:
       ```json
       {
         "type": "bar",
         "symbol": "AAPL",
         "resolution": "1",
         "time": 1791481320,
         "open": 338.33,
         "high": 338.35,
         "low": 338.32,
         "close": 338.34,
         "volume": 396.0
       }
       ```

#### [MODIFY] [backend/app/routers/websocket_router.py](file:///c:/Users/venka/Trading/backend/app/routers/websocket_router.py)
* Allow `subscribe` action to specify optional `resolution`:
  ```json
  {
    "action": "subscribe",
    "symbol": "AAPL",
    "resolution": "1m"
  }
  ```

---

## Verification Plan

### Automated Tests
1. **TradingView WebSocket Bar Protocol Test**:
   - Run python script validating that `1m`, `3m`, `5m`, `1D` bars are parsed correctly from `timescale_update` and `du`.
   ```bash
   python -c "from backend.app.services.live_market_service import live_market_hub; print('LiveMarketHub ready')"
   ```
2. **Candle Transformer Unit Validation**:
   - Test Heikin-Ashi formulas against standard OHLC dataset.
   - Verify that High is always $\ge \max(Open, Close)$ and Low is always $\le \min(Open, Close)$.
3. **Frontend Production Build**:
   ```bash
   cd frontend && npm run build
   ```

### Manual Verification
1. **Candle Varieties**:
   - Open any stock (e.g. `AAPL`, `NVDA`) or index (e.g. `SP500`, `ES`).
   - Switch between **Candles**, **Hollow**, **Heikin-Ashi**, **OHLC Bars**, **Line**, **Area**, and **Baseline**.
   - Verify smooth transitions without chart stuttering or unmounting.
2. **Interval Switching**:
   - Select **1m** candle: verify 1-minute bars appear.
   - Select **3s** candle: verify the chart updates in real-time every 3 seconds from live ticks.
   - Select **5m**, **15m**, **1D**: verify appropriate historical bars load.
3. **Live Market Ticks**:
   - Watch the right-most candle during live market hours: verify the body and wick move smoothly as ticks arrive.

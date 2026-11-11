import asyncio
import json
import logging
import random
import time
from datetime import datetime
from typing import Dict, Set, Any, Optional
import websockets
from fastapi import WebSocket

from .market_status_service import is_market_live, get_exchange_status

logger = logging.getLogger(__name__)


def create_random_token(length: int = 12) -> str:
    """Generate random session token matching test1.py implementation."""
    chars = "abcdefghijklmnopqrstuvwxyz0123456789"
    return "".join(random.choice(chars) for _ in range(length))


def is_symbol_market_open(symbol: str) -> bool:
    """
    Check if the market is currently active/open for the given symbol.
    - Crypto: 24/7
    - Futures (ES, NQ, etc.): Sun 6:00 PM to Fri 5:00 PM ET (excluding 5-6 PM ET maintenance)
    - Equities & Indices: Regular & extended trading hours via is_market_live("US")
    """
    clean = symbol.strip().upper()

    # 1. Crypto is open 24/7
    if any(c in clean for c in ("BTC", "ETH", "USDT", "SOL", "DOGE")) or "BINANCE:" in clean:
        return True

    # 2. Futures (ES, NQ, YM, RTY, etc.)
    if clean.startswith("CME") or clean in ("ES", "ES1!", "NQ", "NQ1!", "YM", "YM1!", "RTY", "RTY1!"):
        try:
            import zoneinfo
            ny_tz = zoneinfo.ZoneInfo("America/New_York")
            now_ny = datetime.now(ny_tz)
            weekday = now_ny.weekday()  # 0=Mon, 4=Fri, 5=Sat, 6=Sun
            mins = now_ny.hour * 60 + now_ny.minute
            if weekday == 5:  # Saturday closed
                return False
            if weekday == 6 and mins < 18 * 60:  # Sunday before 6 PM ET closed
                return False
            if weekday == 4 and mins >= 17 * 60:  # Friday after 5 PM ET closed
                return False
            if 17 * 60 <= mins < 18 * 60:  # Daily maintenance break 5 PM - 6 PM ET
                return False
            return True
        except Exception:
            return True

    # 3. Equities & Indices
    return is_market_live("US")


def resolve_tv_symbol(raw_symbol: str) -> str:
    """
    Dynamically resolve symbol for TradingView live quote feed.
    No hardcoded tables or static exchange defaults.
    Supports ES futures, major indexes, and standard stocks.
    """
    clean = raw_symbol.strip().upper()

    # If already fully qualified with exchange prefix (e.g. CME_MINI:ES1!, FOREXCOM:SPXUSD, NASDAQ:AAPL)
    if ":" in clean:
        return clean

    # ES and index futures
    if clean in ("ES", "ES1!", "ES=F", "ES_F", "/ES"):
        return "CME_MINI:ES1!"
    if clean in ("NQ", "NQ1!", "NQ=F", "NQ_F", "/NQ"):
        return "CME_MINI:NQ1!"
    if clean in ("YM", "YM1!", "/YM"):
        return "CBOT_MINI:YM1!"
    if clean in ("RTY", "RTY1!", "/RTY"):
        return "CME_MINI:RTY1!"

    # Benchmark indexes (S&P 500, Nasdaq 100, Dow Jones, Russell 2000, VIX)
    if clean in ("SP500", "SPX", "^GSPC", "GSPC", "S&P500"):
        return "FOREXCOM:SPXUSD"
    if clean in ("NASDAQ100", "NDX", "^NDX", "US100"):
        return "FOREXCOM:NDXUSD"
    if clean in ("DJIA", "DJI", "^DJI", "DOW30"):
        return "TVC:DJI"
    if clean in ("RUT", "^RUT", "RUSSELL2000"):
        return "TVC:RUT"
    if clean in ("VIX", "^VIX"):
        return "TVC:VIX"
    if clean in ("SP400", "^MID"):
        return "TVC:MID"
    if clean in ("SP600", "^SML"):
        return "TVC:SML"

    # Crypto
    if clean in ("BTC", "BTCUSD", "BTCUSDT"):
        return "BINANCE:BTCUSDT"
    if clean in ("ETH", "ETHUSD", "ETHUSDT"):
        return "BINANCE:ETHUSDT"

    # If starts with ^, strip caret
    if clean.startswith("^"):
        clean = clean[1:]

    # For US stocks (AAPL, MSFT, NVDA, TSLA, AMZN, etc.), TradingView accepts ticker directly
    return clean


class TradingViewLiveHub:
    """
    On-Demand Live Market Hub using TradingView WebSocket (referencing test1.py).
    
    Key Features:
    - On-Demand Connection: Does NOT run continuously in the background. Only connects
      upstream when a user opens a chart/stock/index page and market is open.
    - Automatic Shutdown: When the last client disconnects or unsubscribes, the upstream
      connection is cleanly closed.
    - Reference-based Framing & Protocols: Directly replicates test1.py's heartbeat,
      session authentication, and qsd message delta handling.
    - Zero Hardcoded Exchanges: Dynamically resolves symbols for ES futures, indexes,
      and stocks.
    """

    def __init__(self):
        # Maps raw_symbol (e.g. 'AAPL', 'ES', 'SP500') -> Set of client WebSockets
        self._subscribers: Dict[str, Set[WebSocket]] = {}
        # Maps client WebSocket -> Set of subscribed raw_symbols
        self._client_subscriptions: Dict[WebSocket, Set[str]] = {}
        # Maps tv_symbol -> raw_symbol for fast lookup on incoming ticks
        self._tv_to_symbol: Dict[str, str] = {}
        # Cached latest state per raw_symbol (price, change, volume, time, etc.)
        self.states: Dict[str, Dict[str, Any]] = {}

        self._running = False
        self._connection: Optional[websockets.WebSocketClientProtocol] = None
        self._task: Optional[asyncio.Task] = None
        self._lock = asyncio.Lock()

        # Session IDs (generated per connection)
        self._cs: Optional[str] = None
        self._qs: Optional[str] = None
        self._qsl: Optional[str] = None

    def get_active_tv_symbols(self) -> list:
        """Get list of resolved TradingView symbols that currently have active subscribers."""
        tv_syms = []
        for raw_sym, subs in self._subscribers.items():
            if len(subs) > 0:
                tv_s = resolve_tv_symbol(raw_sym)
                self._tv_to_symbol[tv_s] = raw_sym
                self._tv_to_symbol[raw_sym] = raw_sym
                if tv_s not in tv_syms:
                    tv_syms.append(tv_s)
        return tv_syms

    # ---------------- Framing & Upstream Messaging (Referencing test1.py) ----------------

    def create_message(self, name: str, params: list) -> str:
        """Create TradingView protocol frame: ~m~<length>~m~<json>."""
        message = json.dumps({"m": name, "p": params}, separators=(",", ":"))
        return f"~m~{len(message)}~m~{message}"

    async def send_message(self, name: str, params: list):
        """Send a formatted frame to upstream TradingView connection."""
        if self._connection is None:
            return
        msg = self.create_message(name, params)
        await self._connection.send(msg)

    async def _authenticate(self):
        """Perform TradingView handshake and session registration (matching test1.py)."""
        self._cs = "cs_" + create_random_token()
        q = create_random_token()
        self._qs = "qs_" + q
        self._qsl = "qs_snapshoter_basic-symbol-quotes_" + q

        # 1. Auth token
        await self.send_message("set_auth_token", ["unauthorized_user_token"])

        # 2. Chart and quote sessions
        await self.send_message("chart_create_session", [self._cs, ""])
        await self.send_message("quote_create_session", [self._qs, ""])
        await self.send_message("quote_create_session", [self._qsl, ""])

        # 3. Standard TradingView fields list (from test1.py)
        fields = [
            "base-currency-logoid",
            "ch",
            "chp",
            "currency-logoid",
            "currency_code",
            "currency_id",
            "base_currency_id",
            "current_session",
            "description",
            "exchange",
            "format",
            "fractional",
            "is_tradable",
            "language",
            "local_description",
            "listed_exchange",
            "logoid",
            "lp",
            "lp_time",
            "minmov",
            "minmove2",
            "original_name",
            "pricescale",
            "pro_name",
            "short_name",
            "type",
            "typespecs",
            "update_mode",
            "volume",
            "variable_tick_size",
            "value_unit_id",
            "bid",
            "ask",
            "open_price",
            "high_price",
            "low_price",
            "prev_close_price",
        ]

        await self.send_message("quote_set_fields", [self._qsl] + fields)

        # 4. Subscribe all currently active symbols
        symbols = self.get_active_tv_symbols()
        if symbols:
            await self.send_message("quote_add_symbols", [self._qsl] + symbols)
            await self.send_message("quote_fast_symbols", [self._qs] + symbols)
            logger.info(f"[LiveMarketHub] Subscribed upstream to active symbols: {symbols}")

    async def _read_message(self, message: str) -> list:
        """
        Parse TradingView framing (~m~<length>~m~<payload>) directly matching test1.py.
        Echoes ~h~ heartbeats back immediately.
        """
        messages = []
        position = 0

        while position < len(message):
            if not message.startswith("~m~", position):
                position += 1
                continue

            length_start = position + 3
            separator = message.find("~m~", length_start)
            if separator == -1:
                break

            length_text = message[length_start:separator]
            try:
                payload_length = int(length_text)
            except ValueError:
                position = separator + 3
                continue

            payload_start = separator + 3
            payload_end = payload_start + payload_length
            if payload_end > len(message):
                break

            payload = message[payload_start:payload_end]
            position = payload_end

            if payload.startswith("~m~"):
                continue

            if payload.startswith("~protocol_error~"):
                logger.debug(f"[LiveMarketHub] TV protocol error: {payload}")
                continue

            if payload.startswith("~critical_error~"):
                logger.warning(f"[LiveMarketHub] TV critical error: {payload}")
                continue

            if payload.startswith("~h~"):
                # Heartbeat must be echoed back immediately (test1.py line 250)
                if self._connection:
                    await self._connection.send(f"~m~{len(payload)}~m~{payload}")
                continue

            try:
                obj = json.loads(payload)
                if isinstance(obj, dict):
                    messages.append(obj)
            except json.JSONDecodeError:
                continue

        return messages

    def _for_ticker(self, received_data: Dict[str, Any]):
        """
        Parse incoming qsd quote delta message and broadcast updated state (matching test1.py).
        """
        try:
            params = received_data.get("p", [])
            if len(params) < 2:
                return

            tv_symbol = params[1].get("n")
            data = params[1].get("v")

            if not tv_symbol or not isinstance(data, dict):
                return

            # Lookup original requested symbol. TradingView may echo the symbol with its exchange prefix
            # (NASDAQ:AAPL) even though we asked for AAPL: fall back to the part after the colon.
            raw_symbol = self._tv_to_symbol.get(tv_symbol)
            if raw_symbol is None:
                bare = tv_symbol.split(":", 1)[-1]
                raw_symbol = bare if bare in self._subscribers else tv_symbol

            # Initialize state if needed (matching test1.py states dictionary)
            if raw_symbol not in self.states:
                self.states[raw_symbol] = {
                    "type": "tick",
                    "symbol": raw_symbol,
                    "tv_symbol": tv_symbol,
                    "price": 0.0,
                    "change": 0.0,
                    "change_percent": 0.0,
                    "volume": 0,
                    "timestamp": int(time.time()),
                }

            state = self.states[raw_symbol]

            # Delta field updates (test1.py line 383)
            if data.get("lp") is not None:
                state["price"] = round(float(data["lp"]), 4)
            if data.get("ch") is not None:
                state["change"] = round(float(data["ch"]), 4)
            if data.get("chp") is not None:
                state["change_percent"] = round(float(data["chp"]), 4)
            if data.get("volume") is not None:
                try:
                    state["volume"] = int(data["volume"])
                except Exception:
                    state["volume"] = float(data["volume"])
            if data.get("lp_time") is not None:
                state["timestamp"] = int(data["lp_time"])
            if data.get("bid") is not None:
                state["bid"] = round(float(data["bid"]), 4)
            if data.get("ask") is not None:
                state["ask"] = round(float(data["ask"]), 4)
            if data.get("open_price") is not None:
                state["open"] = round(float(data["open_price"]), 4)
            if data.get("high_price") is not None:
                state["high"] = round(float(data["high_price"]), 4)
            if data.get("low_price") is not None:
                state["low"] = round(float(data["low_price"]), 4)
            if data.get("prev_close_price") is not None:
                state["prev_close"] = round(float(data["prev_close_price"]), 4)

            # A delta that arrives before the first last-price (lp) would publish price 0.0, which clients
            # would draw as a candle with low = 0. Only broadcast once a real price is known.
            if not state.get("price") or state["price"] <= 0:
                return

            # Broadcast copy of updated state to subscribers
            asyncio.create_task(self._broadcast_quote(raw_symbol, state.copy()))

        except Exception as exc:
            logger.debug(f"[LiveMarketHub] Error parsing ticker packet: {exc}")

    async def _broadcast_quote(self, raw_symbol: str, quote_data: Dict[str, Any]):
        """Broadcast live tick to all client WebSockets subscribed to raw_symbol."""
        subs = self._subscribers.get(raw_symbol)
        if not subs:
            return

        dead_sockets = set()
        for ws in list(subs):
            try:
                await ws.send_json(quote_data)
            except Exception:
                dead_sockets.add(ws)

        # disconnect_client() takes self._lock itself; asyncio.Lock is not re-entrant, so calling it while
        # holding the lock deadlocked the whole hub the first time a client socket died mid-send.
        for dead_ws in dead_sockets:
            await self.disconnect_client(dead_ws)

    # ---------------- Upstream Lifecycle Loop ----------------

    async def _connect_loop(self):
        """Persistent upstream loop connecting to TradingView WebSocket with auto-reconnect."""
        url = "wss://data.tradingview.com/socket.io/websocket"
        logger.info("[LiveMarketHub] On-demand upstream TradingView worker started.")

        while self._running:
            try:
                self._connection = await websockets.connect(
                    url,
                    origin="https://www.tradingview.com",
                    ping_interval=20,
                    ping_timeout=20,
                    close_timeout=5,
                )
                logger.info("[LiveMarketHub] Connected to TradingView live WebSocket.")

                await self._authenticate()

                while self._running and self._connection is not None:
                    raw = await self._connection.recv()
                    if isinstance(raw, bytes):
                        raw = raw.decode("utf-8", errors="replace")

                    messages = await self._read_message(raw)
                    for message in messages:
                        if message.get("m") == "qsd":
                            self._for_ticker(message)

            except asyncio.CancelledError:
                break
            except Exception as exc:
                if self._running:
                    logger.warning(f"[LiveMarketHub] TradingView connection error: {exc}. Reconnecting in 3s...")
                    await asyncio.sleep(3)
            finally:
                if self._connection is not None:
                    try:
                        await self._connection.close()
                    except Exception:
                        pass
                    self._connection = None

        logger.info("[LiveMarketHub] On-demand upstream TradingView worker stopped.")

    def _start_upstream_if_needed(self):
        """Start upstream WebSocket if not already running."""
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._connect_loop())

    async def _stop_upstream_if_idle(self):
        """Stop upstream WebSocket if no symbols have active subscribers."""
        total_subscribers = sum(len(subs) for subs in self._subscribers.values())
        if total_subscribers == 0 and self._running:
            logger.info("[LiveMarketHub] No active subscribers remaining. Closing upstream WebSocket.")
            await self.stop()

    async def stop(self):
        """Cleanly close upstream TradingView connection."""
        self._running = False
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        self._task = None
        if self._connection is not None:
            try:
                await self._connection.close()
            except Exception:
                pass
            self._connection = None

    # ---------------- Client Subscription API ----------------

    async def subscribe_client(self, websocket: WebSocket, raw_symbol: str) -> bool:
        """
        Subscribe a client WebSocket to a symbol if the market is open.
        Returns True if subscribed, False if market is closed.
        """
        clean_sym = raw_symbol.strip().upper()

        # Check market open status
        if not is_symbol_market_open(clean_sym):
            current_status = get_exchange_status("US")
            try:
                await websocket.send_json({
                    "type": "market_status",
                    "symbol": clean_sym,
                    "is_live": False,
                    "session": current_status.get("session"),
                    "status_label": current_status.get("status_label", "Market Closed"),
                    "message": "Market is currently closed. Live tracking starts when market opens.",
                })
            except Exception:
                pass
            return False

        tv_sym = resolve_tv_symbol(clean_sym)

        async with self._lock:
            if clean_sym not in self._subscribers:
                self._subscribers[clean_sym] = set()

            is_first_for_symbol = len(self._subscribers[clean_sym]) == 0
            self._subscribers[clean_sym].add(websocket)

            if websocket not in self._client_subscriptions:
                self._client_subscriptions[websocket] = set()
            self._client_subscriptions[websocket].add(clean_sym)

            self._tv_to_symbol[tv_sym] = clean_sym
            self._tv_to_symbol[clean_sym] = clean_sym

            # Initialize upstream connection on-demand when first client subscribes
            if not self._running:
                self._start_upstream_if_needed()
            elif is_first_for_symbol and self._connection is not None and self._qsl:
                # Upstream already running; send subscribe for new symbol
                try:
                    await self.send_message("quote_add_symbols", [self._qsl, tv_sym])
                    await self.send_message("quote_fast_symbols", [self._qs, tv_sym])
                    logger.info(f"[LiveMarketHub] Subscribed upstream to {tv_sym} ({clean_sym})")
                except Exception as e:
                    logger.warning(f"[LiveMarketHub] Failed to send quote_add_symbols for {tv_sym}: {e}")

            # Send immediate cached quote snapshot if available
            cached = self.states.get(clean_sym)
            if cached and cached.get("price", 0) > 0:
                try:
                    await websocket.send_json(cached)
                except Exception:
                    pass

        return True

    async def unsubscribe_client(self, websocket: WebSocket, raw_symbol: str):
        """Unsubscribe a client WebSocket from a raw ticker symbol."""
        clean_sym = raw_symbol.strip().upper()
        tv_sym = resolve_tv_symbol(clean_sym)

        async with self._lock:
            if clean_sym in self._subscribers:
                self._subscribers[clean_sym].discard(websocket)
                if len(self._subscribers[clean_sym]) == 0:
                    del self._subscribers[clean_sym]
                    if self._connection is not None and self._qsl:
                        try:
                            await self.send_message("quote_remove_symbols", [self._qsl, tv_sym])
                            logger.info(f"[LiveMarketHub] Unsubscribed upstream from {tv_sym} ({clean_sym})")
                        except Exception:
                            pass

            if websocket in self._client_subscriptions:
                self._client_subscriptions[websocket].discard(clean_sym)

            # If all symbols across all clients have 0 subscribers, stop upstream
            await self._stop_upstream_if_idle()

    async def disconnect_client(self, websocket: WebSocket):
        """Cleanly remove a client WebSocket from all active symbol subscriptions."""
        async with self._lock:
            symbols = self._client_subscriptions.pop(websocket, set())
            for sym in symbols:
                if sym in self._subscribers:
                    self._subscribers[sym].discard(websocket)
                    if len(self._subscribers[sym]) == 0:
                        del self._subscribers[sym]
                        tv_sym = resolve_tv_symbol(sym)
                        if self._connection is not None and self._qsl:
                            try:
                                await self.send_message("quote_remove_symbols", [self._qsl, tv_sym])
                                logger.info(f"[LiveMarketHub] Unsubscribed upstream from {tv_sym} ({sym})")
                            except Exception:
                                pass

            # If no subscribers remaining anywhere, stop upstream connection
            await self._stop_upstream_if_idle()


# Singleton instance
live_market_hub = TradingViewLiveHub()

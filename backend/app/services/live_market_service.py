import asyncio
import json
import logging
import random
import time
from typing import Dict, Set, Any, Optional
import websockets
from fastapi import WebSocket

from ..db.database import get_db
from .market_status_service import is_market_live

logger = logging.getLogger(__name__)

MIC_TO_TV_PREFIX = {
    "XNAS": "NASDAQ",
    "XNYS": "NYSE",
    "ARCX": "AMEX",
    "BATS": "BATS",
    "XASE": "AMEX",
    "OOTC": "OTC",
}

# Special index and crypto symbols
SPECIAL_TV_MAPPINGS = {
    "^GSPC": "FOREXCOM:SPXUSD",
    "SP500": "FOREXCOM:SPXUSD",
    "SPX": "FOREXCOM:SPXUSD",
    "^NDX": "FOREXCOM:NDXUSD",
    "NDX": "FOREXCOM:NDXUSD",
    "NASDAQ100": "FOREXCOM:NDXUSD",
    "^DJI": "TVC:DJI",
    "DJIA": "TVC:DJI",
    "DJI": "TVC:DJI",
    "^RUT": "TVC:RUT",
    "RUT": "TVC:RUT",
    "^VIX": "TVC:VIX",
    "VIX": "TVC:VIX",
    "BTC": "BINANCE:BTCUSDT",
    "BTCUSD": "BINANCE:BTCUSDT",
    "ETH": "BINANCE:ETHUSDT",
    "ETHUSD": "BINANCE:ETHUSDT",
}

def create_random_token(length: int = 12) -> str:
    chars = "abcdefghijklmnopqrstuvwxyz0123456789"
    return "".join(random.choice(chars) for _ in range(length))


class TradingViewLiveHub:
    """
    Centralized, multiplexed Live Market Hub using TradingView WebSocket.
    Manages a single pooled upstream connection and broadcasts real-time ticks
    to multiple connected frontend clients based on reference-counted subscriptions.
    """
    def __init__(self):
        # Maps raw_symbol (e.g. 'AAPL') -> Set of client WebSockets
        self._subscribers: Dict[str, Set[WebSocket]] = {}
        # Maps client WebSocket -> Set of subscribed raw_symbols
        self._client_subscriptions: Dict[WebSocket, Set[str]] = {}
        # Maps raw_symbol -> tv_symbol ('AAPL' -> 'NASDAQ:AAPL')
        self._symbol_to_tv: Dict[str, str] = {}
        # Maps tv_symbol -> raw_symbol ('NASDAQ:AAPL' -> 'AAPL')
        self._tv_to_symbol: Dict[str, str] = {}
        # Cached latest quote state per raw_symbol
        self._latest_quotes: Dict[str, Dict[str, Any]] = {}
        # Cache for resolved exchange prefixes
        self._mic_cache: Dict[str, str] = {}

        self._running = False
        self._upstream_ws: Optional[websockets.WebSocketClientProtocol] = None
        self._task: Optional[asyncio.Task] = None
        self._qs_session: Optional[str] = None
        self._qsl_session: Optional[str] = None
        self._cs_session: Optional[str] = None
        self._lock = asyncio.Lock()

    def resolve_tv_symbol(self, raw_symbol: str) -> str:
        """Resolve a raw ticker symbol to its TradingView symbol format (e.g. NASDAQ:AAPL)."""
        clean_sym = raw_symbol.strip().upper()
        if clean_sym in self._symbol_to_tv:
            return self._symbol_to_tv[clean_sym]

        # Check special indices/crypto map
        if clean_sym in SPECIAL_TV_MAPPINGS:
            tv_sym = SPECIAL_TV_MAPPINGS[clean_sym]
            self._symbol_to_tv[clean_sym] = tv_sym
            self._tv_to_symbol[tv_sym] = clean_sym
            return tv_sym

        # Already has exchange prefix (e.g. "NASDAQ:AAPL")
        if ":" in clean_sym:
            self._symbol_to_tv[clean_sym] = clean_sym
            self._tv_to_symbol[clean_sym] = clean_sym
            return clean_sym

        # Check cache
        if clean_sym in self._mic_cache:
            prefix = self._mic_cache[clean_sym]
            tv_sym = f"{prefix}:{clean_sym}"
            self._symbol_to_tv[clean_sym] = tv_sym
            self._tv_to_symbol[tv_sym] = clean_sym
            return tv_sym

        # Query database for exchange_mic
        prefix = "NASDAQ"  # Default fallback
        try:
            with get_db() as conn:
                row = conn.execute(
                    "SELECT exchange_mic FROM stocks WHERE symbol = ? LIMIT 1",
                    (clean_sym,)
                ).fetchone()
                if row:
                    mic = row["exchange_mic"] if isinstance(row, dict) else row[0]
                    if mic and mic in MIC_TO_TV_PREFIX:
                        prefix = MIC_TO_TV_PREFIX[mic]
        except Exception as e:
            logger.debug(f"DB lookup for {clean_sym} exchange_mic: {e}")

        self._mic_cache[clean_sym] = prefix
        tv_sym = f"{prefix}:{clean_sym}"
        self._symbol_to_tv[clean_sym] = tv_sym
        self._tv_to_symbol[tv_sym] = clean_sym
        return tv_sym

    # ---------------- Client Subscription Management ----------------

    async def subscribe_client(self, websocket: WebSocket, raw_symbol: str):
        """Subscribe a client WebSocket to a raw ticker symbol."""
        clean_sym = raw_symbol.strip().upper()
        tv_sym = self.resolve_tv_symbol(clean_sym)

        async with self._lock:
            if clean_sym not in self._subscribers:
                self._subscribers[clean_sym] = set()

            is_first_subscriber = len(self._subscribers[clean_sym]) == 0
            self._subscribers[clean_sym].add(websocket)

            if websocket not in self._client_subscriptions:
                self._client_subscriptions[websocket] = set()
            self._client_subscriptions[websocket].add(clean_sym)

            # If first subscriber, send subscription upstream to TradingView
            if is_first_subscriber and self._upstream_ws is not None and self._qsl_session:
                await self._send_upstream_subscribe(tv_sym)

            # Send immediate cached quote snapshot if available
            cached = self._latest_quotes.get(clean_sym)
            if cached:
                try:
                    await websocket.send_json(cached)
                except Exception:
                    pass

    async def unsubscribe_client(self, websocket: WebSocket, raw_symbol: str):
        """Unsubscribe a client WebSocket from a raw ticker symbol."""
        clean_sym = raw_symbol.strip().upper()
        async with self._lock:
            if clean_sym in self._subscribers:
                self._subscribers[clean_sym].discard(websocket)
                if len(self._subscribers[clean_sym]) == 0:
                    del self._subscribers[clean_sym]
                    tv_sym = self.resolve_tv_symbol(clean_sym)
                    if self._upstream_ws is not None and self._qsl_session:
                        await self._send_upstream_unsubscribe(tv_sym)

            if websocket in self._client_subscriptions:
                self._client_subscriptions[websocket].discard(clean_sym)

    async def disconnect_client(self, websocket: WebSocket):
        """Cleanly remove a client WebSocket from all active symbol subscriptions."""
        async with self._lock:
            symbols = self._client_subscriptions.pop(websocket, set())
            for sym in symbols:
                if sym in self._subscribers:
                    self._subscribers[sym].discard(websocket)
                    if len(self._subscribers[sym]) == 0:
                        del self._subscribers[sym]
                        tv_sym = self.resolve_tv_symbol(sym)
                        if self._upstream_ws is not None and self._qsl_session:
                            await self._send_upstream_unsubscribe(tv_sym)

    # ---------------- Upstream TradingView Connection ----------------

    def _create_tv_frame(self, name: str, params: list) -> str:
        """Create a TradingView protocol framed packet: ~m~<length>~m~<json>."""
        payload = json.dumps({"m": name, "p": params}, separators=(",", ":"))
        return f"~m~{len(payload)}~m~{payload}"

    async def _send_upstream_subscribe(self, tv_symbol: str):
        """Send quote subscription upstream to TradingView."""
        if not self._upstream_ws or not self._qsl_session:
            return
        try:
            msg_add = self._create_tv_frame("quote_add_symbols", [self._qsl_session, tv_symbol])
            msg_fast = self._create_tv_frame("quote_fast_symbols", [self._qs_session, tv_symbol])
            await self._upstream_ws.send(msg_add)
            await self._upstream_ws.send(msg_fast)
            logger.info(f"Subscribed upstream to {tv_symbol}")
        except Exception as e:
            logger.warning(f"Failed to subscribe upstream to {tv_symbol}: {e}")

    async def _send_upstream_unsubscribe(self, tv_symbol: str):
        """Send quote removal upstream to TradingView."""
        if not self._upstream_ws or not self._qsl_session:
            return
        try:
            msg_rem = self._create_tv_frame("quote_remove_symbols", [self._qsl_session, tv_symbol])
            await self._upstream_ws.send(msg_rem)
            logger.info(f"Unsubscribed upstream from {tv_symbol}")
        except Exception as e:
            logger.warning(f"Failed to unsubscribe upstream from {tv_symbol}: {e}")

    async def _authenticate_tv(self):
        """Initialize TradingView session and register watched symbols."""
        self._cs_session = "cs_" + create_random_token()
        token = create_random_token()
        self._qs_session = "qs_" + token
        self._qsl_session = "qs_snapshoter_basic-symbol-quotes_" + token

        # 1. Auth token
        await self._upstream_ws.send(self._create_tv_frame("set_auth_token", ["unauthorized_user_token"]))
        # 2. Sessions
        await self._upstream_ws.send(self._create_tv_frame("chart_create_session", [self._cs_session, ""]))
        await self._upstream_ws.send(self._create_tv_frame("quote_create_session", [self._qs_session, ""]))
        await self._upstream_ws.send(self._create_tv_frame("quote_create_session", [self._qsl_session, ""]))

        # 3. Fields
        fields = [
            "lp",
            "ch",
            "chp",
            "volume",
            "lp_time",
            "bid",
            "ask",
            "open_price",
            "high_price",
            "low_price",
            "prev_close_price",
        ]
        await self._upstream_ws.send(
            self._create_tv_frame("quote_set_fields", [self._qsl_session] + fields)
        )

        # 4. Subscribe all currently active symbols
        active_tv_symbols = [
            self.resolve_tv_symbol(sym)
            for sym, subs in self._subscribers.items()
            if len(subs) > 0
        ]
        if active_tv_symbols:
            await self._upstream_ws.send(
                self._create_tv_frame("quote_add_symbols", [self._qsl_session] + active_tv_symbols)
            )
            await self._upstream_ws.send(
                self._create_tv_frame("quote_fast_symbols", [self._qs_session] + active_tv_symbols)
            )
            logger.info(f"Re-subscribed upstream to {len(active_tv_symbols)} active symbols")

    def _parse_tv_frames(self, raw_msg: str):
        """Parse TradingView's ~m~<len>~m~<payload> stream framing."""
        frames = []
        pos = 0
        while pos < len(raw_msg):
            if not raw_msg.startswith("~m~", pos):
                pos += 1
                continue

            length_start = pos + 3
            separator = raw_msg.find("~m~", length_start)
            if separator == -1:
                break

            length_text = raw_msg[length_start:separator]
            try:
                payload_len = int(length_text)
            except ValueError:
                pos = separator + 3
                continue

            payload_start = separator + 3
            payload_end = payload_start + payload_len
            if payload_end > len(raw_msg):
                break

            payload = raw_msg[payload_start:payload_end]
            pos = payload_end

            # Heartbeat check
            if payload.startswith("~h~"):
                frames.append({"type": "heartbeat", "payload": payload})
                continue

            try:
                obj = json.loads(payload)
                if isinstance(obj, dict):
                    frames.append({"type": "json", "data": obj})
            except json.JSONDecodeError:
                pass

        return frames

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

        if dead_sockets:
            async with self._lock:
                for dead_ws in dead_sockets:
                    await self.disconnect_client(dead_ws)

    def _handle_qsd_message(self, message: Dict[str, Any]):
        """Extract live market data from TradingView 'qsd' packet and trigger broadcast."""
        params = message.get("p", [])
        if len(params) < 2:
            return

        node = params[1]
        tv_symbol = node.get("n")
        data = node.get("v")

        if not tv_symbol or not isinstance(data, dict):
            return

        # Map to raw symbol
        raw_symbol = self._tv_to_symbol.get(tv_symbol)
        if not raw_symbol:
            raw_symbol = tv_symbol.split(":")[-1]

        # Extract values
        price = data.get("lp")
        change = data.get("ch")
        change_pct = data.get("chp")
        volume = data.get("volume")
        lp_time = data.get("lp_time")
        bid = data.get("bid")
        ask = data.get("ask")
        high = data.get("high_price")
        low = data.get("low_price")
        open_p = data.get("open_price")
        prev_close = data.get("prev_close_price")

        # Update cached quote state
        existing = self._latest_quotes.get(raw_symbol, {
            "type": "tick",
            "symbol": raw_symbol,
            "tv_symbol": tv_symbol,
            "timestamp": int(time.time()),
        })

        if price is not None:
            existing["price"] = round(float(price), 4)
        if change is not None:
            existing["change"] = round(float(change), 4)
        if change_pct is not None:
            existing["change_percent"] = round(float(change_pct), 4)
        if volume is not None:
            existing["volume"] = int(volume)
        if lp_time is not None:
            existing["timestamp"] = int(lp_time)
        if bid is not None:
            existing["bid"] = round(float(bid), 4)
        if ask is not None:
            existing["ask"] = round(float(ask), 4)
        if high is not None:
            existing["high"] = round(float(high), 4)
        if low is not None:
            existing["low"] = round(float(low), 4)
        if open_p is not None:
            existing["open"] = round(float(open_p), 4)
        if prev_close is not None:
            existing["prev_close"] = round(float(prev_close), 4)

        self._latest_quotes[raw_symbol] = existing

        # Dispatch async broadcast non-blockingly
        asyncio.create_task(self._broadcast_quote(raw_symbol, existing))

    async def _run_loop(self):
        """Persistent upstream loop connecting to TradingView WebSocket with auto-reconnect."""
        url = "wss://data.tradingview.com/socket.io/websocket"
        retry_delay = 1.0

        while self._running:
            try:
                logger.info("Connecting to upstream TradingView WebSocket...")
                async with websockets.connect(
                    url,
                    origin="https://www.tradingview.com",
                    ping_interval=20,
                    ping_timeout=20,
                    close_timeout=5,
                ) as ws:
                    self._upstream_ws = ws
                    retry_delay = 1.0  # Reset on successful connect
                    logger.info("Connected to upstream TradingView WebSocket.")

                    await self._authenticate_tv()

                    while self._running:
                        raw = await ws.recv()
                        if isinstance(raw, bytes):
                            raw = raw.decode("utf-8", errors="replace")

                        frames = self._parse_tv_frames(raw)
                        for frame in frames:
                            if frame["type"] == "heartbeat":
                                # Echo heartbeat back
                                hb_payload = frame["payload"]
                                await ws.send(f"~m~{len(hb_payload)}~m~{hb_payload}")
                            elif frame["type"] == "json":
                                data = frame["data"]
                                if data.get("m") == "qsd":
                                    self._handle_qsd_message(data)

            except asyncio.CancelledError:
                break
            except Exception as exc:
                if self._running:
                    logger.warning(f"TradingView connection error: {exc}. Reconnecting in {retry_delay:.1f}s...")
                    await asyncio.sleep(retry_delay)
                    retry_delay = min(retry_delay * 1.5, 15.0)
            finally:
                self._upstream_ws = None

    def start(self):
        """Start the live market hub background worker."""
        if self._running:
            return
        self._running = True
        self._task = asyncio.create_task(self._run_loop())
        logger.info("TradingViewLiveHub started.")

    async def stop(self):
        """Stop the live market hub and close upstream connection."""
        self._running = False
        if self._task and not self._task.done():
            self._task.cancel()
            try:
                await self._task
            except asyncio.CancelledError:
                pass
        self._upstream_ws = None
        logger.info("TradingViewLiveHub stopped.")


# Singleton instance
live_market_hub = TradingViewLiveHub()

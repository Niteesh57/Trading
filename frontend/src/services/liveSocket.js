/**
 * Real-time WebSocket Client for Advanced Formula Live Market Stream.
 * Handles auto-reconnect with exponential backoff, subscription multiplexing,
 * heartbeat keep-alives, and multi-subscriber dispatching.
 */

class LiveSocketService {
  constructor() {
    this.ws = null;
    this.listeners = new Map(); // Map<symbol, Set<Function>>
    this.statusListeners = new Set();
    this.connectionState = 'disconnected'; // 'connected' | 'connecting' | 'disconnected'
    this.reconnectAttempts = 0;
    this.maxReconnectAttempts = 20;
    this.reconnectTimer = null;
    this.pingTimer = null;
    this.marketStatus = null;
    this.retryTimers = new Map(); // symbol -> timeout for "market closed" re-subscribes

    if (typeof window !== 'undefined') {
      window.addEventListener('online', () => {
        console.info('[LiveSocket] Internet reconnected. Re-establishing live stream.');
        this.reconnectAttempts = 0;
        if (this.reconnectTimer) {
          clearTimeout(this.reconnectTimer);
          this.reconnectTimer = null;
        }
        this.connect();
      });
    }
  }

  getWsUrl() {
    const isHttps = window.location.protocol === 'https:';
    const wsProto = isHttps ? 'wss:' : 'ws:';
    
    // In local dev, backend runs on port 8000 while frontend runs on 5173
    if (window.location.port === '5173' || window.location.hostname === 'localhost' || window.location.hostname === '127.0.0.1') {
      return `${wsProto}//127.0.0.1:8000/api/ws/live`;
    }
    
    return `${wsProto}//${window.location.host}/api/ws/live`;
  }

  connect() {
    if (this.ws && (this.ws.readyState === WebSocket.OPEN || this.ws.readyState === WebSocket.CONNECTING)) {
      return;
    }

    this._setConnectionState('connecting');
    const url = this.getWsUrl();

    let ws;
    try {
      ws = new WebSocket(url);
      this.ws = ws;
    } catch (err) {
      console.warn('[LiveSocket] WebSocket creation failed:', err);
      this._scheduleReconnect();
      return;
    }

    // Handlers of a replaced socket (e.g. one that was still CLOSING) must not touch the current state.
    this.ws.onopen = () => {
      if (this.ws !== ws) return;
      this._setConnectionState('connected');
      this.reconnectAttempts = 0;
      this._startHeartbeat();

      // Re-subscribe all active symbols on reconnect
      for (const [symbol, callbacks] of this.listeners.entries()) {
        if (callbacks.size > 0) {
          this._send({ action: 'subscribe', symbol });
        }
      }
    };

    this.ws.onmessage = (event) => {
      if (this.ws !== ws) return;
      try {
        const data = JSON.parse(event.data);
        this._handleMessage(data);
      } catch (err) {
        console.warn('[LiveSocket] Failed to parse frame:', err);
      }
    };

    this.ws.onerror = (err) => {
      console.debug('[LiveSocket] Connection error:', err);
    };

    this.ws.onclose = () => {
      if (this.ws !== ws) return;
      this._setConnectionState('disconnected');
      this._stopHeartbeat();
      this._scheduleReconnect();
    };
  }

  _scheduleReconnect() {
    if (this.reconnectTimer) return;

    // Fast backoff up to 8s, then steady retry every 8s indefinitely so connection always resumes
    const delay = this.reconnectAttempts < 6
      ? Math.min(1000 * Math.pow(1.4, this.reconnectAttempts), 8000)
      : 8000;

    this.reconnectAttempts++;
    this.reconnectTimer = setTimeout(() => {
      this.reconnectTimer = null;
      this.connect();
    }, delay);
  }

  _startHeartbeat() {
    this._stopHeartbeat();
    this.pingTimer = setInterval(() => {
      if (this.ws && this.ws.readyState === WebSocket.OPEN) {
        this._send({ action: 'ping' });
      }
    }, 25000);
  }

  _stopHeartbeat() {
    if (this.pingTimer) {
      clearInterval(this.pingTimer);
      this.pingTimer = null;
    }
  }

  _setConnectionState(state) {
    this.connectionState = state;
    for (const listener of this.statusListeners) {
      try {
        listener(state);
      } catch (e) {
        console.error(e);
      }
    }
  }

  _send(payload) {
    if (this.ws && this.ws.readyState === WebSocket.OPEN) {
      try {
        this.ws.send(JSON.stringify(payload));
      } catch (err) {
        console.warn('[LiveSocket] Send error:', err);
      }
    }
  }

  isMarketOpen() {
    return Boolean(this.marketStatus && (this.marketStatus.is_open || this.marketStatus.is_live));
  }

  _handleMessage(msg) {
    if (msg.type === 'connected') {
      if (msg.market_status) {
        this.marketStatus = msg.market_status;
        this._setConnectionState(this.connectionState);
      }
      return;
    }

    if (msg.type === 'pong') {
      return;
    }

    // The hub refuses subscriptions while the market is closed and never retries on its own:
    // ask again later so the stream starts when the market opens without a page reload.
    if (msg.type === 'market_status' && msg.symbol && msg.is_live === false) this._retrySubscribeLater(msg.symbol);

    // Ticks or Market Status updates for a specific symbol
    const symbol = msg.symbol;
    if (symbol && this.listeners.has(symbol)) {
      const callbacks = this.listeners.get(symbol);
      for (const cb of callbacks) {
        try {
          cb(msg);
        } catch (err) {
          console.error('[LiveSocket] Callback error:', err);
        }
      }
    }
  }

  _retrySubscribeLater(symbol, delayMs = 60000) {
    const sym = String(symbol).trim().toUpperCase();
    if (this.retryTimers.has(sym)) return;
    const timer = setTimeout(() => {
      this.retryTimers.delete(sym);
      if (this.listeners.get(sym)?.size > 0) this._send({ action: 'subscribe', symbol: sym });
    }, delayMs);
    this.retryTimers.set(sym, timer);
  }

  /**
   * Subscribe to live updates for a symbol.
   * Returns an unsubscribe function for React useEffect cleanup.
   */
  subscribe(symbol, callback) {
    if (!symbol || !callback) return () => {};
    const cleanSym = symbol.trim().toUpperCase();

    if (!this.listeners.has(cleanSym)) {
      this.listeners.set(cleanSym, new Set());
    }

    const callbacks = this.listeners.get(cleanSym);
    const isFirst = callbacks.size === 0;
    callbacks.add(callback);

    this.connect();

    if (isFirst) {
      this._send({ action: 'subscribe', symbol: cleanSym });
    }

    return () => this.unsubscribe(cleanSym, callback);
  }

  /**
   * Unsubscribe from live updates for a symbol.
   */
  unsubscribe(symbol, callback) {
    if (!symbol) return;
    const cleanSym = symbol.trim().toUpperCase();

    if (this.listeners.has(cleanSym)) {
      const callbacks = this.listeners.get(cleanSym);
      if (callback) {
        callbacks.delete(callback);
      } else {
        callbacks.clear();
      }

      if (callbacks.size === 0) {
        this.listeners.delete(cleanSym);
        clearTimeout(this.retryTimers.get(cleanSym));
        this.retryTimers.delete(cleanSym);
        this._send({ action: 'unsubscribe', symbol: cleanSym });
      }
    }
  }

  addStatusListener(callback) {
    this.statusListeners.add(callback);
    callback(this.connectionState);
    return () => this.statusListeners.delete(callback);
  }
}

export const liveSocket = new LiveSocketService();

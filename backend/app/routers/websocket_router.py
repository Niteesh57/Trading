import json
import logging
import time
from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from ..services.live_market_service import live_market_hub
from ..services.market_status_service import get_exchange_status

logger = logging.getLogger(__name__)

router = APIRouter(tags=["Real-time Live WebSocket Stream"])


async def _handle_websocket_client(websocket: WebSocket):
    await websocket.accept()
    
    # Send initial connection acknowledgment with market status
    status = get_exchange_status("US")
    await websocket.send_json({
        "type": "connected",
        "message": "Connected to QuantPulse Live Market Stream",
        "market_status": status,
        "timestamp": int(time.time()),
    })

    try:
        while True:
            raw_text = await websocket.receive_text()
            try:
                data = json.loads(raw_text)
            except json.JSONDecodeError:
                continue

            action = data.get("action")
            symbol = data.get("symbol")

            if action == "subscribe" and symbol:
                clean_sym = symbol.strip().upper()
                await live_market_hub.subscribe_client(websocket, clean_sym)
                
                # Check current market status
                current_status = get_exchange_status("US")
                if not current_status.get("is_live", False):
                    await websocket.send_json({
                        "type": "market_status",
                        "symbol": clean_sym,
                        "is_live": False,
                        "session": current_status.get("session"),
                        "status_label": current_status.get("status_label", "Market Closed"),
                        "message": "Market closed. Fallback to Yahoo Finance active.",
                    })

            elif action == "unsubscribe" and symbol:
                clean_sym = symbol.strip().upper()
                await live_market_hub.unsubscribe_client(websocket, clean_sym)

            elif action == "ping":
                await websocket.send_json({
                    "type": "pong",
                    "timestamp": int(time.time()),
                })

    except WebSocketDisconnect:
        logger.debug("Client disconnected normally.")
    except Exception as exc:
        logger.debug(f"Client connection closed with error: {exc}")
    finally:
        await live_market_hub.disconnect_client(websocket)


@router.websocket("/api/ws/live")
async def websocket_live_endpoint(websocket: WebSocket):
    """Primary live market streaming endpoint."""
    await _handle_websocket_client(websocket)


@router.websocket("/ws/live")
async def websocket_live_alias_endpoint(websocket: WebSocket):
    """Convenience alias endpoint."""
    await _handle_websocket_client(websocket)

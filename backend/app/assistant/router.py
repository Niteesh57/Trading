from uuid import UUID

import json

from fastapi import APIRouter, Body, Depends, HTTPException, Request, Response
from fastapi.responses import StreamingResponse
from starlette.concurrency import run_in_threadpool

from ..core.security import get_current_user
from ..repositories.user_repository import get_user_by_id
from . import chat_demo, chat_stream, provider, repository, service, sessions, tools
from .models import ChatSessionSave, FinishRequest, SpeechRequest, TurnRequest, VoicePreference

def private_response(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


def active_user(claims=Depends(get_current_user)):
    account = get_user_by_id(claims["id"])
    if not account:
        raise HTTPException(401, "Please sign in again.")
    if not account.get("is_active"):
        raise HTTPException(403, "This account is disabled.")
    return {"id": account["id"], "role": account["role"], "plan": account.get("plan")}


router = APIRouter(prefix="/api/assistant", tags=["Market assistant"], dependencies=[Depends(private_response)])

_CAPABILITIES = {"structured_readings": True, "guided_readings": True, "chart_knowledge": True, "stock_reports": True,
                 "us_market_calendar": True}


@router.get("/capabilities")
def capabilities():
    return _CAPABILITIES


@router.get("/history")
def get_history(before: UUID | None = None, user=Depends(active_user)):
    rows = repository.history(user["id"], limit=41, before=before)
    voice = {**provider.voice_capabilities(), "preference": repository.voice_preference(user["id"])}
    return {"configured": provider.configured(), "voice": voice, **_CAPABILITIES,
            "turns": rows[-40:], "older": rows[-40]["request_id"] if len(rows) > 40 else None}


@router.put("/voice")
def save_voice(preference: VoicePreference, user=Depends(active_user)):
    if preference.engine == "provider" and preference.id not in provider.speech_voices():
        raise HTTPException(422, "That speech provider voice is unavailable.")
    return repository.save_voice_preference(user["id"], preference)


@router.post("/turns")
def start_turn(request: TurnRequest, user=Depends(active_user)):
    return service.start(user, request)


@router.post("/turns/{request_id}/results")
def finish_turn(request_id: UUID, payload: FinishRequest, user=Depends(active_user)):
    return service.finish(user, request_id, payload)


@router.post("/chat")
def chat(request: chat_stream.ChatRequest, user=Depends(active_user)):
    """Streaming chat with tool calling. Server-sent events: reasoning, tool calls and results, answer text."""
    demo = chat_demo.enabled()  # ASSISTANT_DEMO=1: scripted events, no model or provider needed
    if not demo and not provider.configured():
        raise HTTPException(503, "Configure ASSISTANT_BASE_URL and ASSISTANT_MODEL on the backend to enable chat.")

    def events():
        source = chat_demo.run_demo(request.message) if demo else chat_stream.run_chat(request, user)
        for event in source:
            yield f"data: {json.dumps(event, ensure_ascii=False)}\n\n"

    return StreamingResponse(events(), media_type="text/event-stream",
                             headers={"Cache-Control": "no-store", "X-Accel-Buffering": "no"})


@router.get("/sessions")
def list_chat_sessions(user=Depends(active_user)):
    """Saved chats, newest first (titles only), for the Super Formula sidebar."""
    return {"sessions": sessions.list_sessions(user["id"])}


@router.get("/sessions/{session_id}")
def get_chat_session(session_id: UUID, user=Depends(active_user)):
    row = sessions.get_session(user["id"], session_id)
    if not row:
        raise HTTPException(404, "That chat was not found. It may have been deleted.")
    return row


@router.put("/sessions/{session_id}")
def save_chat_session(session_id: UUID, payload: ChatSessionSave, user=Depends(active_user)):
    if len(json.dumps(payload.messages, ensure_ascii=False).encode()) > sessions.MAX_BYTES:
        raise HTTPException(413, "This chat is too long to save. Start a new chat.")
    title = payload.title or "New chat"
    row = sessions.save_session(user["id"], session_id, title, payload.messages)
    if not row:
        raise HTTPException(404, "That chat was not found.")
    return row


@router.delete("/sessions/{session_id}")
def delete_chat_session(session_id: UUID, user=Depends(active_user)):
    if not sessions.delete_session(user["id"], session_id):
        raise HTTPException(404, "That chat was not found. It may have been deleted already.")
    return {"deleted": 1}


@router.delete("/sessions")
def delete_all_chat_sessions(user=Depends(active_user)):
    """Clear every saved chat for this user, permanently."""
    return {"deleted": sessions.delete_all(user["id"])}


@router.get("/tools")
def tool_catalog(user=Depends(active_user)):
    """The data tools the assistant (and the MCP endpoint) can call, with their input schemas."""
    return {"tools": tools.catalog()}


@router.post("/tools/{name}")
def run_tool(name: str, arguments: dict = Body(default_factory=dict), user=Depends(active_user)):
    try:
        return tools.run_for_user(user, name, arguments)
    except tools.ToolError as err:
        raise HTTPException(err.status, err.message) from None


@router.post("/transcribe")
async def transcribe(request: Request, user=Depends(active_user)):
    media_type = request.headers.get("content-type", "").partition(";")[0].lower()
    extensions = {"audio/webm": "webm", "audio/mp4": "mp4", "audio/ogg": "ogg", "audio/wav": "wav"}
    if media_type not in extensions:
        raise HTTPException(415, "Unsupported recording format.")
    audio = bytearray()
    async for chunk in request.stream():
        if len(audio) + len(chunk) > 8_000_000:
            raise HTTPException(413, "Recording exceeds the 8 MB limit.")
        audio.extend(chunk)
    if not audio:
        raise HTTPException(422, "The recording was empty.")
    return await run_in_threadpool(provider.transcribe, bytes(audio), media_type, extensions[media_type])


@router.post("/speech")
def speech(payload: SpeechRequest, user=Depends(active_user)):
    return Response(provider.speak(payload.text, payload.voice), media_type="audio/mpeg", headers={"Cache-Control": "no-store"})

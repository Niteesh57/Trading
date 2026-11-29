from uuid import UUID

from fastapi import APIRouter, Depends, HTTPException, Request, Response
from starlette.concurrency import run_in_threadpool

from ..core.security import get_current_user
from ..repositories.user_repository import get_user_by_id
from . import provider, repository, service
from .models import FinishRequest, SpeechRequest, TurnRequest, VoicePreference

def private_response(response: Response):
    response.headers["Cache-Control"] = "private, no-store"


def active_user(claims=Depends(get_current_user)):
    account = get_user_by_id(claims["id"])
    if not account:
        raise HTTPException(401, "Please sign in again.")
    if not account.get("is_active"):
        raise HTTPException(403, "This account is disabled.")
    return {"id": account["id"], "role": account["role"]}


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

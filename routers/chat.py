from fastapi import APIRouter

from schemas.chat import ChatRequest, ChatResponse
from services.ai_service import ai_service

router = APIRouter()


@router.post("/chat", response_model=ChatResponse)
async def chat(request: ChatRequest):

    answer = await ai_service.chat(request.message)

    return ChatResponse(
        response=answer
    )
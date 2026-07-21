from pydantic import BaseModel


class ChatRequest(BaseModel):
    """Body for POST /chat."""
    message: str
    session_id: str = "default" 
class ChatResponse(BaseModel):
    """Response from POST /chat."""
    response: str
    session_id: str
# Frontend integration notes

## Conversation and streaming pattern

Every chat is backed by an ID returned from `POST /conversations`. The client sends every user prompt, including prompts in a document conversation, to `POST /chat/stream` with that ID as `session_id`. The backend is the sole authority for agent selection.

`streamMessage` accepts an `AbortSignal`, applies a 90-second response timeout, appends SSE `chunk` values immediately, and uses the final SSE `agent` value to update the UI. Do not add client-side routing, `/rag/ask` fallbacks, or regenerate requests without a backend idempotency/regenerate endpoint.

## Documents and authentication

PDF uploads create a backend conversation before calling `/rag/upload`; a 10 MB client limit complements backend validation. The visible attachment record is stored locally to restore the document context after refresh. Removing it only hides it in this browser; it deliberately does not delete backend files or vectors.

The browser never reads API keys from `VITE_*` variables. Production deployments should use a same-origin service or trusted reverse proxy to attach `X-API-Key` or `Authorization` credentials.

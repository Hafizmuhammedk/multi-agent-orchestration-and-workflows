# Backend

FastAPI backend for the Mentrex Academy multi-agent assistant.

## Run

```bash
uvicorn main:app --reload --port 8000
```

## Redis cache and memory

Redis is optional. When `REDIS_URL` is configured, the backend uses Redis for:

- context-aware LLM response caching to reduce repeat model calls
- cached conversation reads for faster history loading
- shared backend memory across API workers

```bash
export REDIS_URL="redis://localhost:6379/0"
export REDIS_NAMESPACE="mentrex"
export LLM_CACHE_TTL_SECONDS=3600
export CONVERSATION_CACHE_TTL_SECONDS=86400
```

Set `REDIS_ENABLED=false` or leave `REDIS_URL` empty to run with the existing
SQLite-only behavior.

For terminal chat:

```bash
python orchestrator.py
```

## Structure

```text
app/
  agents/      Alex, Simon, and Ethan agent factories
  core/        shared logger, event helpers, and filesystem paths
  prompts/     system prompts for agents and team routing
  rag/         PDF ingest and inference for Ethan
  schemas/     API request/response models
  services/    AI service and conversation store
  tools/       Airtable, course, fee, and Simon guard tools
main.py        FastAPI app implementation
orchestrator.py terminal chat implementation
```

`main.py` and `orchestrator.py` in this folder are compatibility wrappers, so
existing commands keep working while the real code lives under `app/`.

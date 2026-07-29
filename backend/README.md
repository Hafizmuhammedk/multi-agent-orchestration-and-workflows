# Backend

FastAPI backend for the Mentrex Academy multi-agent assistant.

## Run

```bash
uvicorn main:app --reload --port 8000
```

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

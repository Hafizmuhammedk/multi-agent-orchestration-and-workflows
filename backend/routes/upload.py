"""Validated media uploads for chat conversations."""

from pathlib import Path
from uuid import uuid4

from fastapi import APIRouter, File, Form, HTTPException, UploadFile, status

from conversation_store import conversation_store

router = APIRouter(prefix="/uploads", tags=["Uploads"])

UPLOAD_ROOT = Path(__file__).resolve().parent.parent / "uploads"
MAX_FILE_SIZE = 10 * 1024 * 1024
MAX_FILES = 5
CHUNK_SIZE = 1024 * 1024
ALLOWED_TYPES = {"application/pdf"}
ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".gif", ".webp"}


def _is_allowed(file: UploadFile) -> bool:
    extension = Path(file.filename or "").suffix.lower()
    content_type = file.content_type or ""
    return extension in ALLOWED_EXTENSIONS and (
        content_type.startswith("image/") or content_type in ALLOWED_TYPES
    )


@router.post("", status_code=status.HTTP_201_CREATED)
async def upload_media(
    conversation_id: str = Form(...),
    files: list[UploadFile] = File(...),
) -> dict[str, list[dict[str, str | int]]]:
    """Store images and PDFs associated with an existing conversation."""
    try:
        conversation_store.get(conversation_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail="Conversation not found") from exc

    if not files or len(files) > MAX_FILES:
        raise HTTPException(
            status_code=400,
            detail=f"Upload between 1 and {MAX_FILES} files at a time.",
        )

    invalid_file = next((file for file in files if not _is_allowed(file)), None)
    if invalid_file:
        raise HTTPException(
            status_code=415,
            detail=f"{invalid_file.filename or 'File'} is not a supported image or PDF.",
        )

    destination = UPLOAD_ROOT / conversation_id
    destination.mkdir(parents=True, exist_ok=True)
    stored_paths: list[Path] = []
    attachments: list[dict[str, str | int]] = []

    try:
        for upload in files:
            extension = Path(upload.filename or "").suffix.lower()
            stored_name = f"{uuid4().hex}{extension}"
            stored_path = destination / stored_name
            stored_paths.append(stored_path)
            size = 0

            with stored_path.open("wb") as output:
                while chunk := await upload.read(CHUNK_SIZE):
                    size += len(chunk)
                    if size > MAX_FILE_SIZE:
                        raise HTTPException(
                            status_code=413,
                            detail=f"{upload.filename or 'File'} exceeds the 10 MB limit.",
                        )
                    output.write(chunk)

            attachments.append(
                {
                    "id": uuid4().hex,
                    "name": upload.filename or stored_name,
                    "contentType": upload.content_type or "application/octet-stream",
                    "size": size,
                    "url": f"/uploads/files/{conversation_id}/{stored_name}",
                }
            )
    except Exception:
        for stored_path in stored_paths:
            stored_path.unlink(missing_ok=True)
        raise
    finally:
        for upload in files:
            await upload.close()

    return {"attachments": attachments}

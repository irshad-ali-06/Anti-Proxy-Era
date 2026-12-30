"""FastAPI ML microservice for Anti Proxy Era.

Endpoints:
  GET  /health         — readiness check and active model metadata
  POST /enroll-face    — extract normalized 128-d face embedding from 1–3 selfies
  POST /recognize      — match classroom photos or lab video clip against roster
  POST /enroll-voice   — optional lightweight voice fallback embedding extraction
  POST /verify-voice   — optional desk voice fallback verification

Privacy:
  All uploaded photos are decoded strictly in memory. Video clips are written to
  a short-lived temporary file and deleted immediately in a `finally` block.
"""

from __future__ import annotations

import json
import os
from contextlib import asynccontextmanager
from typing import Any

import httpx
from dotenv import load_dotenv
from fastapi import FastAPI, File, Form, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware

from core.face_engine import (
    DETECTOR_NAME,
    EMBEDDING_DIM,
    MODEL_NAME,
    FaceEngine,
    decode_image_bytes,
)
from core.matcher import (
    DEFAULT_SFACE_THRESHOLD,
    RosterEntry,
    match_faces_across_frames,
    parse_embedding,
)
from core.video_frames import sample_sharp_frames
from core.voice_fallback import (
    VOICE_MODEL_NAME,
    extract_voice_embedding,
    verify_voice_sample,
)

load_dotenv()

MAX_PHOTO_BYTES = 15 * 1024 * 1024  # 15 MB per photo
MAX_VIDEO_BYTES = 80 * 1024 * 1024  # 80 MB per clip
MAX_AUDIO_BYTES = 15 * 1024 * 1024  # 15 MB per audio clip
MAX_CLASSROOM_PHOTOS = 8
MAX_ENROLL_PHOTOS = 3

FACE_SCORE_THRESHOLD = float(os.getenv("FACE_SCORE_THRESHOLD", "0.60"))
FACE_MATCH_THRESHOLD = float(
    os.getenv("FACE_MATCH_THRESHOLD", str(DEFAULT_SFACE_THRESHOLD))
)
VIDEO_TARGET_FPS = float(os.getenv("VIDEO_TARGET_FPS", "1.5"))
VIDEO_MAX_FRAMES = int(os.getenv("VIDEO_MAX_FRAMES", "20"))
VOICE_MATCH_THRESHOLD = float(os.getenv("VOICE_MATCH_THRESHOLD", "0.78"))
SUPABASE_URL = os.getenv("SUPABASE_URL", "").rstrip("/")
SUPABASE_ANON_KEY = os.getenv("SUPABASE_ANON_KEY", "")

allowed_origins_raw = os.getenv(
    "ALLOWED_ORIGINS", "http://localhost:3000,http://127.0.0.1:3000"
)
ALLOWED_ORIGINS = [
    origin.strip() for origin in allowed_origins_raw.split(",") if origin.strip()
]

face_engine = FaceEngine(
    model_dir=os.getenv("FACE_MODEL_DIR", "./models"),
    score_threshold=FACE_SCORE_THRESHOLD,
)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    # Warm up ONNX models once at boot so first request is instantaneous
    face_engine.load()
    yield


app = FastAPI(
    title="Anti Proxy Era ML Service",
    version="1.0.0",
    description="Face recognition (YuNet + SFace ONNX) & optional voice fallback API",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=ALLOWED_ORIGINS,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


async def _read_bounded(upload: UploadFile, max_bytes: int, label: str) -> bytes:
    data = await upload.read(max_bytes + 1)
    if len(data) > max_bytes:
        raise HTTPException(
            status_code=413,
            detail=f"{label} exceeds maximum size of {max_bytes // (1024 * 1024)} MB.",
        )
    if not data:
        raise HTTPException(status_code=400, detail=f"{label} is empty.")
    return data


async def _fetch_roster_from_supabase(subject_id: str) -> list[RosterEntry]:
    """Optional fallback when /recognize is called directly without roster_json."""
    if not SUPABASE_URL or not SUPABASE_ANON_KEY or "your-project" in SUPABASE_URL:
        return []

    headers = {
        "apikey": SUPABASE_ANON_KEY,
        "Authorization": f"Bearer {SUPABASE_ANON_KEY}",
    }
    async with httpx.AsyncClient(timeout=10.0) as client:
        enroll_res = await client.get(
            f"{SUPABASE_URL}/rest/v1/enrollments",
            params={"subject_id": f"eq.{subject_id}", "select": "student_id"},
            headers=headers,
        )
        if enroll_res.status_code != 200:
            return []
        student_ids = [row["student_id"] for row in enroll_res.json()]
        if not student_ids:
            return []

        id_list = ",".join(student_ids)
        users_res = await client.get(
            f"{SUPABASE_URL}/rest/v1/users",
            params={
                "id": f"in.({id_list})",
                "select": "id,name,roll_no,face_embedding",
            },
            headers=headers,
        )
        if users_res.status_code != 200:
            return []

        entries: list[RosterEntry] = []
        for u in users_res.json():
            entries.append(
                RosterEntry(
                    student_id=str(u["id"]),
                    name=str(u.get("name") or ""),
                    roll_no=u.get("roll_no"),
                    embedding=parse_embedding(u.get("face_embedding")),
                )
            )
        return entries


def _parse_roster_json(raw_json: str) -> list[RosterEntry]:
    try:
        parsed = json.loads(raw_json)
    except json.JSONDecodeError as exc:
        raise HTTPException(status_code=400, detail=f"Invalid roster_json: {exc}") from exc

    if not isinstance(parsed, list):
        raise HTTPException(status_code=400, detail="roster_json must be a JSON array.")

    roster: list[RosterEntry] = []
    for item in parsed:
        if not isinstance(item, dict):
            continue
        student_id = item.get("student_id") or item.get("id")
        if not student_id:
            continue
        roster.append(
            RosterEntry(
                student_id=str(student_id),
                name=str(item.get("name") or ""),
                roll_no=item.get("roll_no"),
                embedding=parse_embedding(item.get("face_embedding")),
            )
        )
    return roster


@app.get("/health")
async def health() -> dict[str, Any]:
    return {
        "status": "ok",
        "ready": face_engine.is_ready,
        "model": MODEL_NAME,
        "detector": DETECTOR_NAME,
        "embedding_dim": EMBEDDING_DIM,
        "voice_model": VOICE_MODEL_NAME,
        "match_threshold": FACE_MATCH_THRESHOLD,
        "device": "cpu (arm64)",
    }


@app.post("/enroll-face")
async def enroll_face(
    files: list[UploadFile] = File(...),
    student_id: str | None = Form(default=None),
) -> dict[str, Any]:
    if not files:
        raise HTTPException(status_code=400, detail="Upload 1 to 3 clear portrait photos.")
    if len(files) > MAX_ENROLL_PHOTOS:
        raise HTTPException(
            status_code=400,
            detail=f"Maximum {MAX_ENROLL_PHOTOS} enrollment photos allowed.",
        )

    raw_images: list[bytes] = []
    for idx, f in enumerate(files, start=1):
        raw_images.append(await _read_bounded(f, MAX_PHOTO_BYTES, f"Photo #{idx}"))

    try:
        result = face_engine.build_enrollment_embedding(raw_images)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "ok": True,
        "student_id": student_id,
        **result,
    }


@app.post("/recognize")
async def recognize(
    subject_id: str = Form(...),
    mode: str = Form("photo"),
    files: list[UploadFile] = File(default=[]),
    roster_json: str | None = Form(default=None),
) -> dict[str, Any]:
    if mode not in {"photo", "video"}:
        raise HTTPException(status_code=400, detail="mode must be 'photo' or 'video'.")
    if not files:
        raise HTTPException(
            status_code=400,
            detail="Please upload at least one classroom photo or lab video clip.",
        )

    roster: list[RosterEntry] = []
    if roster_json:
        roster = _parse_roster_json(roster_json)
    else:
        roster = await _fetch_roster_from_supabase(subject_id)

    warnings: list[str] = []
    frames_embeddings: list[list[Any]] = []
    frames_analyzed = 0
    filtered_blurry = 0
    total_faces = 0

    try:
        if mode == "photo":
            chosen_files = files[:MAX_CLASSROOM_PHOTOS]
            if len(files) > MAX_CLASSROOM_PHOTOS:
                warnings.append(
                    f"Only the first {MAX_CLASSROOM_PHOTOS} photos were analyzed."
                )
            for idx, f in enumerate(chosen_files, start=1):
                raw = await _read_bounded(f, MAX_PHOTO_BYTES, f"Photo #{idx}")
                bgr = decode_image_bytes(raw)
                faces = face_engine.extract_faces(bgr)
                frames_embeddings.append([face.embedding for face in faces])
                frames_analyzed += 1
                total_faces += len(faces)
        else:
            video_upload = files[0]
            raw_vid = await _read_bounded(video_upload, MAX_VIDEO_BYTES, "Lab video")
            sampled = sample_sharp_frames(
                raw_vid,
                video_upload.filename or "clip.mp4",
                target_fps=VIDEO_TARGET_FPS,
                max_frames=VIDEO_MAX_FRAMES,
            )
            filtered_blurry = sampled.filtered_blurry
            for frame in sampled.frames:
                faces = face_engine.extract_faces(frame)
                frames_embeddings.append([face.embedding for face in faces])
                frames_analyzed += 1
                total_faces += len(faces)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    results, enrolled_count = match_faces_across_frames(
        roster,
        frames_embeddings,
        threshold=FACE_MATCH_THRESHOLD,
    )
    matched_count = sum(1 for r in results if r["detected"])

    if roster and enrolled_count == 0:
        warnings.append(
            "No students in this roster have real face embeddings enrolled yet."
        )
    if total_faces == 0:
        warnings.append("No faces were detected in the uploaded media.")

    return {
        "results": results,
        "faces_detected": total_faces,
        "frames_analyzed": frames_analyzed,
        "filtered_blurry_frames": filtered_blurry,
        "enrolled_count": enrolled_count,
        "matched_count": matched_count,
        "model": MODEL_NAME,
        "threshold": FACE_MATCH_THRESHOLD,
        "warnings": warnings,
    }


@app.post("/enroll-voice")
async def enroll_voice(
    file: UploadFile = File(...),
    student_id: str | None = Form(default=None),
) -> dict[str, Any]:
    raw_audio = await _read_bounded(file, MAX_AUDIO_BYTES, "Voice sample")
    try:
        embedding = extract_voice_embedding(raw_audio)
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "ok": True,
        "student_id": student_id,
        "embedding": embedding,
    }


@app.post("/verify-voice")
async def verify_voice(
    file: UploadFile = File(...),
    student_id: str | None = Form(default=None),
    enrolled_embedding_json: str = Form(...),
) -> dict[str, Any]:
    raw_audio = await _read_bounded(file, MAX_AUDIO_BYTES, "Voice probe")
    try:
        raw_emb = json.loads(enrolled_embedding_json)
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=400, detail=f"Invalid enrolled_embedding_json: {exc}"
        ) from exc

    enrolled_vec = parse_embedding(raw_emb)
    if enrolled_vec is None:
        raise HTTPException(
            status_code=400,
            detail="Student does not have a valid enrolled voice embedding yet.",
        )

    try:
        verdict = verify_voice_sample(
            raw_audio, enrolled_vec, threshold=VOICE_MATCH_THRESHOLD
        )
    except ValueError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc

    return {
        "ok": True,
        "student_id": student_id,
        **verdict,
    }

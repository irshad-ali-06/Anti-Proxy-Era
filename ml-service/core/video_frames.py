"""Lab video frame sampling and blur filtering.

Writes uploaded video bytes only to a short-lived temporary file and ALWAYS
deletes it in a `finally` block so no raw student video remains on disk.
"""

from __future__ import annotations

import os
import tempfile
from dataclasses import dataclass
from pathlib import Path

import cv2
import numpy as np

from core.face_engine import compute_sharpness

ALLOWED_VIDEO_EXTENSIONS = {".mp4", ".mov", ".m4v", ".webm", ".avi", ".mkv"}


@dataclass
class SampledVideoFrames:
    """Sharp representative BGR frames extracted from a lab pan clip."""

    frames: list[np.ndarray]
    total_video_frames: int
    fps: float
    duration_sec: float
    sampled_candidates: int
    filtered_blurry: int


def sample_sharp_frames(
    video_bytes: bytes,
    filename: str = "clip.mp4",
    *,
    target_fps: float = 1.5,
    max_frames: int = 20,
    blur_threshold: float = 45.0,
) -> SampledVideoFrames:
    """Extract evenly spaced, sharp frames from raw uploaded video bytes."""
    if not video_bytes:
        raise ValueError("Empty video file.")

    suffix = Path(filename or "clip.mp4").suffix.lower()
    if suffix not in ALLOWED_VIDEO_EXTENSIONS:
        suffix = ".mp4"

    tmp_path: str | None = None
    cap: cv2.VideoCapture | None = None
    try:
        with tempfile.NamedTemporaryFile(
            prefix="ape_vid_", suffix=suffix, delete=False
        ) as tmp:
            tmp.write(video_bytes)
            tmp_path = tmp.name

        cap = cv2.VideoCapture(tmp_path)
        if not cap.isOpened():
            raise ValueError(
                "Could not open video clip. Please upload an MP4, MOV, or WebM video."
            )

        fps = float(cap.get(cv2.CAP_PROP_FPS) or 0.0)
        if fps <= 0.1 or fps > 240.0:
            fps = 30.0
        total_frames = int(cap.get(cv2.CAP_PROP_FRAME_COUNT) or 0)
        duration_sec = (total_frames / fps) if total_frames > 0 else 0.0

        # Sample slightly more candidates than max_frames so blur filtering can pick the best
        frame_step = max(1, int(round(fps / max(0.5, target_fps))))
        max_candidates = max(max_frames * 2, 28)

        candidates: list[tuple[int, float, np.ndarray]] = []
        frame_idx = 0
        while len(candidates) < max_candidates:
            ok, frame = cap.read()
            if not ok or frame is None:
                break
            if frame_idx % frame_step == 0:
                # Downscale very large 4K frames early to keep RAM modest
                h, w = frame.shape[:2]
                if max(h, w) > 1600:
                    scale = 1600.0 / float(max(h, w))
                    frame = cv2.resize(
                        frame,
                        (max(1, int(round(w * scale))), max(1, int(round(h * scale)))),
                        interpolation=cv2.INTER_AREA,
                    )
                sharp = compute_sharpness(frame)
                candidates.append((frame_idx, sharp, frame))
            frame_idx += 1

        if total_frames == 0:
            total_frames = frame_idx
            duration_sec = total_frames / fps

        if not candidates:
            raise ValueError("Video clip contained no readable frames.")

        sharp_candidates = [c for c in candidates if c[1] >= blur_threshold]
        filtered_blurry = len(candidates) - len(sharp_candidates)

        # If lighting is soft and every frame dipped below threshold, fall back to sharpest frames
        pool = sharp_candidates if len(sharp_candidates) >= 2 else sorted(
            candidates, key=lambda c: c[1], reverse=True
        )

        # Trim to max_frames while keeping even chronological coverage across the lab pan
        if len(pool) > max_frames:
            pool_chrono = sorted(pool, key=lambda c: c[0])
            picks = np.linspace(0, len(pool_chrono) - 1, num=max_frames, dtype=int)
            selected = [pool_chrono[i][2] for i in picks]
        else:
            selected = [c[2] for c in sorted(pool, key=lambda c: c[0])]

        return SampledVideoFrames(
            frames=selected,
            total_video_frames=total_frames,
            fps=round(fps, 2),
            duration_sec=round(duration_sec, 2),
            sampled_candidates=len(candidates),
            filtered_blurry=filtered_blurry,
        )
    finally:
        if cap is not None:
            cap.release()
        if tmp_path and os.path.exists(tmp_path):
            try:
                os.unlink(tmp_path)
            except OSError:
                pass

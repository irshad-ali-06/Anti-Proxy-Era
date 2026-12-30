"""Face detection and normalized embedding extraction using OpenCV YuNet + SFace.

Both models are Apache-2.0 official OpenCV Zoo ONNX networks that run cleanly
on Apple Silicon (arm64) CPU via opencv-python-headless — zero cmake, dlib, or
PyTorch required.
"""

from __future__ import annotations

import io
import os
import threading
from dataclasses import dataclass
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import cv2
import httpx
import numpy as np
from PIL import Image, ImageOps

from core.matcher import l2_normalize

YUNET_FILENAME = "face_detection_yunet_2023mar.onnx"
SFACE_FILENAME = "face_recognition_sface_2021dec.onnx"

YUNET_URL = (
    "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
    f"face_detection_yunet/{YUNET_FILENAME}"
)
SFACE_URL = (
    "https://media.githubusercontent.com/media/opencv/opencv_zoo/main/models/"
    f"face_recognition_sface/{SFACE_FILENAME}"
)

YUNET_MIN_BYTES = 100_000
SFACE_MIN_BYTES = 10_000_000

MODEL_NAME = "sface-2021dec"
DETECTOR_NAME = "yunet-2023mar"
EMBEDDING_DIM = 128
MAX_IMAGE_SIDE = 1600


@dataclass
class DetectedFace:
    """One detected face aligned and embedded from an image or video frame."""

    embedding: np.ndarray
    bbox: tuple[int, int, int, int]
    det_score: float
    sharpness: float


def _download_if_missing(url: str, dest: Path, min_bytes: int) -> None:
    """Atomically download an ONNX model if missing or truncated."""
    if dest.exists() and dest.stat().st_size >= min_bytes:
        return

    dest.parent.mkdir(parents=True, exist_ok=True)
    tmp_path = dest.with_suffix(dest.suffix + ".tmp")
    try:
        with httpx.Client(follow_redirects=True, timeout=httpx.Timeout(120.0, connect=20.0)) as client:
            with client.stream(
                "GET", url, headers={"User-Agent": "AntiProxyEra-MLService/1.0"}
            ) as resp:
                resp.raise_for_status()
                with open(tmp_path, "wb") as fh:
                    for chunk in resp.iter_bytes(chunk_size=1024 * 256):
                        fh.write(chunk)
        size = tmp_path.stat().st_size
        if size < min_bytes:
            raise RuntimeError(
                f"Downloaded {dest.name} is unexpectedly small ({size} bytes)."
            )
        tmp_path.replace(dest)
    except Exception:
        if tmp_path.exists():
            tmp_path.unlink(missing_ok=True)
        raise


def decode_image_bytes(image_bytes: bytes, max_side: int = MAX_IMAGE_SIDE) -> np.ndarray:
    """Decode raw image bytes in memory into an EXIF-oriented BGR OpenCV array."""
    if not image_bytes:
        raise ValueError("Empty image file.")

    try:
        with Image.open(io.BytesIO(image_bytes)) as pil_img:
            oriented = ImageOps.exif_transpose(pil_img)
            rgb = oriented.convert("RGB")
            w, h = rgb.size
            longest = max(w, h)
            if longest > max_side:
                scale = max_side / float(longest)
                new_size = (max(1, int(round(w * scale))), max(1, int(round(h * scale))))
                rgb = rgb.resize(new_size, Image.Resampling.LANCZOS)
            arr = np.asarray(rgb, dtype=np.uint8)
    except Exception as exc:
        raise ValueError(f"Could not decode image: {exc}") from exc

    return cv2.cvtColor(arr, cv2.COLOR_RGB2BGR)


def compute_sharpness(bgr_region: np.ndarray) -> float:
    """Estimate image/face sharpness via variance of Laplacian."""
    if bgr_region.size == 0:
        return 0.0
    gray = cv2.cvtColor(bgr_region, cv2.COLOR_BGR2GRAY)
    return float(cv2.Laplacian(gray, cv2.CV_64F).var())


class FaceEngine:
    """Thread-safe wrapper around OpenCV YuNet detector and SFace recognizer."""

    def __init__(
        self,
        model_dir: str | Path | None = None,
        score_threshold: float = 0.60,
        nms_threshold: float = 0.30,
    ) -> None:
        base_dir = Path(model_dir or os.getenv("FACE_MODEL_DIR", "./models"))
        if not base_dir.is_absolute():
            base_dir = Path(__file__).resolve().parent.parent / base_dir
        self.model_dir = base_dir
        self.score_threshold = float(score_threshold)
        self.nms_threshold = float(nms_threshold)
        self._lock = threading.Lock()
        self._detector: cv2.FaceDetectorYN | None = None
        self._recognizer: cv2.FaceRecognizerSF | None = None

    @property
    def is_ready(self) -> bool:
        return self._detector is not None and self._recognizer is not None

    def load(self) -> None:
        """Ensure ONNX weights exist locally and initialize OpenCV DNN engines."""
        with self._lock:
            if self._detector is not None and self._recognizer is not None:
                return

            yunet_path = self.model_dir / YUNET_FILENAME
            sface_path = self.model_dir / SFACE_FILENAME

            _download_if_missing(YUNET_URL, yunet_path, YUNET_MIN_BYTES)
            _download_if_missing(SFACE_URL, sface_path, SFACE_MIN_BYTES)

            self._detector = cv2.FaceDetectorYN.create(
                str(yunet_path),
                "",
                (320, 320),
                self.score_threshold,
                self.nms_threshold,
                500,
            )
            self._recognizer = cv2.FaceRecognizerSF.create(str(sface_path), "")

    def extract_faces(
        self, bgr_image: np.ndarray, *, max_side: int = MAX_IMAGE_SIDE
    ) -> list[DetectedFace]:
        """Detect, align, and embed every face inside a BGR image."""
        if not self.is_ready:
            self.load()

        h, w = bgr_image.shape[:2]
        if h == 0 or w == 0:
            return []

        work = bgr_image
        if max(h, w) > max_side:
            scale = max_side / float(max(h, w))
            work = cv2.resize(
                bgr_image,
                (max(1, int(round(w * scale))), max(1, int(round(h * scale)))),
                interpolation=cv2.INTER_AREA,
            )
            h, w = work.shape[:2]

        detected: list[DetectedFace] = []
        with self._lock:
            assert self._detector is not None and self._recognizer is not None
            self._detector.setInputSize((w, h))
            _, raw_faces = self._detector.detect(work)
            if raw_faces is None or len(raw_faces) == 0:
                return []

            for face in raw_faces:
                x, y, fw, fh = [int(round(v)) for v in face[:4]]
                det_score = float(face[14]) if len(face) > 14 else 1.0

                x1 = max(0, x)
                y1 = max(0, y)
                x2 = min(w, x + max(1, fw))
                y2 = min(h, y + max(1, fh))
                crop = work[y1:y2, x1:x2]
                sharpness = compute_sharpness(crop)

                aligned = self._recognizer.alignCrop(work, face)
                feature = self._recognizer.feature(aligned)
                vec = l2_normalize(feature.reshape(-1).astype(np.float32))
                if vec.size != EMBEDDING_DIM or not np.any(vec):
                    continue

                detected.append(
                    DetectedFace(
                        embedding=vec,
                        bbox=(x1, y1, max(1, x2 - x1), max(1, y2 - y1)),
                        det_score=det_score,
                        sharpness=sharpness,
                    )
                )

        # Sort largest face first (useful for portrait enrollment)
        detected.sort(key=lambda f: f.bbox[2] * f.bbox[3] * f.det_score, reverse=True)
        return detected

    def build_enrollment_embedding(
        self, image_bytes_list: list[bytes]
    ) -> dict[str, Any]:
        """Extract and average normalized embeddings from 1-3 enrollment selfies."""
        if not image_bytes_list:
            raise ValueError("Please upload at least one clear portrait photo.")

        vectors: list[np.ndarray] = []
        sharpness_scores: list[float] = []
        warnings: list[str] = []

        for idx, raw in enumerate(image_bytes_list, start=1):
            bgr = decode_image_bytes(raw)
            faces = self.extract_faces(bgr)
            if not faces:
                warnings.append(f"Photo #{idx}: no clear face detected (skipped).")
                continue
            if len(faces) > 1:
                warnings.append(
                    f"Photo #{idx}: {len(faces)} faces detected — used the largest centered face."
                )
            primary = faces[0]
            vectors.append(primary.embedding)
            sharpness_scores.append(primary.sharpness)

        if not vectors:
            raise ValueError(
                "No clear face detected in the uploaded photo(s). "
                "Please use well-lit front-facing portraits."
            )

        stacked = np.vstack(vectors)
        mean_vec = l2_normalize(np.mean(stacked, axis=0))
        avg_sharpness = float(np.mean(sharpness_scores))
        # Map Laplacian variance (roughly 20..300) to a readable 0..100 quality score
        quality_score = round(min(99.0, max(35.0, 35.0 + (avg_sharpness / 250.0) * 64.0)), 1)

        return {
            "embedding": {
                "model": MODEL_NAME,
                "detector": DETECTOR_NAME,
                "dim": int(mean_vec.size),
                "vector": [round(float(x), 6) for x in mean_vec.tolist()],
                "photo_count": len(vectors),
                "quality_score": quality_score,
                "enrolled_at": datetime.now(timezone.utc).isoformat(),
            },
            "faces_found": len(vectors),
            "photos_received": len(image_bytes_list),
            "quality_score": quality_score,
            "warnings": warnings,
        }

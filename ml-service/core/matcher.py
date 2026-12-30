"""Cosine similarity matching and multi-frame deduplication."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

import numpy as np

DEFAULT_SFACE_THRESHOLD = 0.363


def l2_normalize(vec: np.ndarray) -> np.ndarray:
    """Return unit-length float32 vector (or zeros if norm is tiny)."""
    arr = np.asarray(vec, dtype=np.float32).reshape(-1)
    norm = float(np.linalg.norm(arr))
    if norm < 1e-12:
        return np.zeros_like(arr, dtype=np.float32)
    return arr / norm


def parse_embedding(raw: Any) -> np.ndarray | None:
    """Extract a normalized 1-D vector from Supabase JSONB (`vector` or list)."""
    if raw is None:
        return None
    vec_data: Any = None
    if isinstance(raw, list):
        vec_data = raw
    elif isinstance(raw, dict):
        # Ignore old mock enrollment placeholders ({ "mock": true, ... })
        if raw.get("mock") is True and "vector" not in raw:
            return None
        vec_data = raw.get("vector") or raw.get("embedding")
    if not isinstance(vec_data, list) or len(vec_data) == 0:
        return None
    try:
        arr = np.asarray([float(v) for v in vec_data], dtype=np.float32)
    except (TypeError, ValueError):
        return None
    if not np.all(np.isfinite(arr)):
        return None
    normed = l2_normalize(arr)
    return normed if np.any(normed) else None


def cosine_similarity(a: np.ndarray, b: np.ndarray) -> float:
    """Cosine similarity between two vectors (dimension mismatch returns -1)."""
    if a.shape != b.shape or a.size == 0:
        return -1.0
    ua = l2_normalize(a)
    ub = l2_normalize(b)
    return float(np.clip(np.dot(ua, ub), -1.0, 1.0))


def similarity_to_confidence(similarity: float, threshold: float) -> float:
    """Map SFace cosine similarity cleanly onto a readable 0..99.9 confidence scale."""
    if similarity < threshold:
        return round(max(0.0, (similarity / max(threshold, 0.01)) * 60.0), 1)
    span = max(0.05, 0.85 - threshold)
    scaled = 72.0 + ((similarity - threshold) / span) * 27.0
    return round(min(99.9, max(72.0, scaled)), 1)


@dataclass
class RosterEntry:
    student_id: str
    embedding: np.ndarray | None
    name: str = ""
    roll_no: str | None = None


def match_faces_across_frames(
    roster: list[RosterEntry],
    frames_embeddings: list[list[np.ndarray]],
    *,
    threshold: float = DEFAULT_SFACE_THRESHOLD,
) -> tuple[list[dict[str, Any]], int]:
    """Match detected faces per frame (1-to-1) and deduplicate across all frames.

    Returns `(results_matching_roster_order, enrolled_students_count)`.
    """
    enrolled = [r for r in roster if r.embedding is not None]
    best_similarity: dict[str, float] = {}
    matched_frame_count: dict[str, int] = {}

    for face_list in frames_embeddings:
        if not face_list or not enrolled:
            continue

        # Score all (face, enrolled_student) pairs in this single frame
        pairs: list[tuple[float, int, str]] = []
        for face_idx, face_vec in enumerate(face_list):
            for student in enrolled:
                assert student.embedding is not None
                sim = cosine_similarity(face_vec, student.embedding)
                if sim >= threshold:
                    pairs.append((sim, face_idx, student.student_id))

        # Greedy one-to-one assignment per frame so one face never matches two students
        pairs.sort(key=lambda item: item[0], reverse=True)
        used_faces: set[int] = set()
        used_students: set[str] = set()

        for sim, face_idx, student_id in pairs:
            if face_idx in used_faces or student_id in used_students:
                continue
            used_faces.add(face_idx)
            used_students.add(student_id)
            matched_frame_count[student_id] = matched_frame_count.get(student_id, 0) + 1
            if sim > best_similarity.get(student_id, -1.0):
                best_similarity[student_id] = sim

    results: list[dict[str, Any]] = []
    for student in roster:
        sim = best_similarity.get(student.student_id)
        if sim is not None:
            results.append(
                {
                    "student_id": student.student_id,
                    "detected": True,
                    "confidence_score": similarity_to_confidence(sim, threshold),
                    "similarity": round(sim, 4),
                    "matched_frames": matched_frame_count.get(student.student_id, 0),
                }
            )
        else:
            results.append(
                {
                    "student_id": student.student_id,
                    "detected": False,
                    "confidence_score": None,
                    "similarity": None,
                    "matched_frames": 0,
                }
            )

    return results, len(enrolled)

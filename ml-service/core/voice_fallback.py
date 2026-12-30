"""Lightweight optional voice fallback check (pure NumPy + SciPy + SoundFile).

Extracts a compact MFCC + spectral summary voiceprint from WAV/FLAC/OGG clips
(or PCM-WAV recorded directly in the browser) and compares cosine similarity.
Intended ONLY as a secondary teacher-desk fallback when classroom lighting
obscures a student's face — never as a standalone anti-spoofing gate.
"""

from __future__ import annotations

import io
from datetime import datetime, timezone
from typing import Any

import numpy as np
import soundfile as sf
from scipy.fftpack import dct
from scipy.signal import resample_poly

from core.matcher import cosine_similarity, l2_normalize

TARGET_SR = 16_000
N_FFT = 512
WIN_LEN = 400  # 25ms at 16kHz
HOP_LEN = 160  # 10ms at 16kHz
N_MELS = 26
N_MFCC = 13
VOICE_MODEL_NAME = "mfcc-stats-v1"


def _hz_to_mel(hz: float) -> float:
    return 2595.0 * np.log10(1.0 + hz / 700.0)


def _mel_to_hz(mel: np.ndarray) -> np.ndarray:
    return 700.0 * (10.0 ** (mel / 2595.0) - 1.0)


def _mel_filterbank(sr: int, n_fft: int, n_mels: int) -> np.ndarray:
    low_mel = _hz_to_mel(80.0)
    high_mel = _hz_to_mel(sr / 2.0)
    mel_points = np.linspace(low_mel, high_mel, n_mels + 2)
    hz_points = _mel_to_hz(mel_points)
    bins = np.floor((n_fft + 1) * hz_points / sr).astype(int)

    fb = np.zeros((n_mels, n_fft // 2 + 1), dtype=np.float32)
    for m in range(1, n_mels + 1):
        f_left, f_center, f_right = bins[m - 1], bins[m], bins[m + 1]
        if f_center > f_left:
            for k in range(f_left, f_center):
                fb[m - 1, k] = (k - f_left) / float(f_center - f_left)
        if f_right > f_center:
            for k in range(f_center, f_right):
                fb[m - 1, k] = (f_right - k) / float(f_right - f_center)
    return fb


def _load_audio_mono_16k(audio_bytes: bytes) -> tuple[np.ndarray, float]:
    """Decode WAV/FLAC/OGG audio bytes in memory and resample to mono 16kHz."""
    if not audio_bytes:
        raise ValueError("Empty audio file.")
    try:
        signal, sr = sf.read(io.BytesIO(audio_bytes), dtype="float32", always_2d=True)
    except Exception as exc:
        raise ValueError(
            "Unsupported audio format. Please record or upload WAV, FLAC, or OGG audio."
        ) from exc

    mono = np.mean(signal, axis=1)
    if mono.size == 0:
        raise ValueError("Audio clip is empty.")

    if sr != TARGET_SR:
        gcd = int(np.gcd(int(sr), TARGET_SR))
        mono = resample_poly(mono, TARGET_SR // gcd, int(sr) // gcd).astype(np.float32)

    duration_sec = float(mono.size) / float(TARGET_SR)
    if duration_sec < 0.25:
        raise ValueError("Voice sample is too short (minimum 0.25 seconds).")

    # Peak normalize lightly
    peak = float(np.max(np.abs(mono)))
    if peak < 1e-4:
        raise ValueError("Voice sample is silent. Please speak closer to the microphone.")
    mono = mono / peak
    return mono, duration_sec


def extract_voice_embedding(audio_bytes: bytes) -> dict[str, Any]:
    """Extract a normalized MFCC summary embedding dict from an audio clip."""
    signal, duration_sec = _load_audio_mono_16k(audio_bytes)

    # Pre-emphasis filter to boost speech formants
    emphasized = np.append(signal[0], signal[1:] - 0.97 * signal[:-1])
    if emphasized.size < WIN_LEN:
        emphasized = np.pad(emphasized, (0, WIN_LEN - emphasized.size))

    num_frames = 1 + (emphasized.size - WIN_LEN) // HOP_LEN
    indices = (
        np.tile(np.arange(WIN_LEN), (num_frames, 1))
        + np.tile(np.arange(0, num_frames * HOP_LEN, HOP_LEN), (WIN_LEN, 1)).T
    )
    frames = emphasized[indices] * np.hamming(WIN_LEN).astype(np.float32)

    # Simple RMS energy voice-activity filter
    rms = np.sqrt(np.mean(frames ** 2, axis=1) + 1e-12)
    threshold = max(0.02, float(np.percentile(rms, 35)))
    active = frames[rms >= threshold]
    if active.shape[0] < 3:
        active = frames

    mag = np.abs(np.fft.rfft(active, n=N_FFT))
    power = (1.0 / N_FFT) * (mag ** 2)
    fb = _mel_filterbank(TARGET_SR, N_FFT, N_MELS)
    mel_energy = np.dot(power, fb.T)
    mel_energy = np.where(mel_energy <= 1e-10, 1e-10, mel_energy)
    log_mel = np.log(mel_energy)

    mfcc = dct(log_mel, type=2, axis=1, norm="ortho")[:, 1 : N_MFCC + 1]
    if mfcc.shape[0] > 2:
        delta = np.gradient(mfcc, axis=0)
    else:
        delta = np.zeros_like(mfcc)

    # Cepstral mean + std + delta std => 3 * 13 = 39-dim normalized vector
    raw_vec = np.concatenate(
        [
            np.mean(mfcc, axis=0),
            np.std(mfcc, axis=0),
            np.std(delta, axis=0),
        ]
    )
    vec = l2_normalize(raw_vec)

    return {
        "model": VOICE_MODEL_NAME,
        "dim": int(vec.size),
        "vector": [round(float(x), 6) for x in vec.tolist()],
        "duration_sec": round(duration_sec, 2),
        "enrolled_at": datetime.now(timezone.utc).isoformat(),
    }


def verify_voice_sample(
    audio_bytes: bytes,
    enrolled_vector: np.ndarray,
    *,
    threshold: float = 0.78,
) -> dict[str, Any]:
    """Compare a live voice clip against an enrolled MFCC summary embedding."""
    probe = extract_voice_embedding(audio_bytes)
    probe_vec = np.asarray(probe["vector"], dtype=np.float32)
    similarity = cosine_similarity(probe_vec, enrolled_vector)
    verified = similarity >= threshold
    confidence = round(min(99.5, max(0.0, similarity * 100.0)), 1)

    return {
        "verified": bool(verified),
        "similarity": round(similarity, 4),
        "confidence_score": confidence,
        "threshold": threshold,
        "duration_sec": probe["duration_sec"],
        "model": VOICE_MODEL_NAME,
        "note": (
            "Lightweight voice fallback match passed."
            if verified
            else "Voice sample did not meet similarity threshold."
        ),
    }

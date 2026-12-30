"use client";

import { useEffect, useRef, useState } from "react";
import {
  CheckCircle2,
  Loader2,
  Mic,
  ShieldCheck,
  TriangleAlert,
  Upload,
  X,
} from "lucide-react";
import { recordWavClip } from "@/lib/audio-wav";
import {
  USE_MOCK_ML,
  verifyVoiceSample,
  type VoiceVerifyResponse,
} from "@/lib/ml-client";
import type { UserProfile } from "@/lib/types";

interface VoiceDeskModalProps {
  student: UserProfile | null;
  onClose: () => void;
  onConfirm: (
    studentId: string,
    status?: "voice_present" | "manual_present"
  ) => void;
}

const WAVE_HEIGHTS = [
  0.4, 0.72, 0.55, 0.92, 0.65, 0.38, 0.84, 1, 0.76, 0.45, 0.68, 0.9, 0.52,
  0.74, 0.42, 0.88, 0.6, 0.35, 0.7, 0.5,
];

export function VoiceDeskModal({
  student,
  onClose,
  onConfirm,
}: VoiceDeskModalProps) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<VoiceVerifyResponse | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const hasEnrolledVoice = Boolean(
    student?.voice_embedding &&
      Array.isArray(student.voice_embedding.vector) &&
      student.voice_embedding.vector.length > 0
  );

  useEffect(() => {
    setBusy(false);
    setError(null);
    setResult(null);
  }, [student]);

  if (!student) return null;

  const runVerification = async (audio: File | Blob) => {
    if (!student.voice_embedding) return;
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const res = await verifyVoiceSample(
        audio,
        student.voice_embedding,
        student.id
      );
      setResult(res);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Voice verification failed."
      );
    } finally {
      setBusy(false);
    }
  };

  const handleRecordAndVerify = async () => {
    setError(null);
    setResult(null);
    setBusy(true);
    try {
      const wav = await recordWavClip(3000);
      await runVerification(wav);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Could not access microphone. Try uploading a WAV clip instead."
      );
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="voice-desk-title"
    >
      <div
        className="absolute inset-0 bg-[#181410]/45 backdrop-blur-[3px]"
        onClick={onClose}
      />
      <div className="animate-modal-rise relative w-full max-w-md rounded-2xl border border-border-warm bg-surface p-6 shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close voice verification"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-stone transition hover:bg-canvas hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="inline-flex items-center gap-2 rounded-full border border-[#C7D3E3] bg-[#EDF2F7] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-navy">
          <Mic className="h-3.5 w-3.5" />
          Voice Verification Desk
        </div>

        <h2
          id="voice-desk-title"
          className="mt-3 font-display text-2xl font-medium text-ink"
        >
          {student.name}
        </h2>
        <p className="font-mono text-xs text-stone">
          {student.roll_no ?? student.email}
        </p>

        {/* Waveform preview stage */}
        <div className="mt-5 rounded-2xl border border-border-warm bg-canvas px-5 py-6">
          <div
            className="flex h-16 items-center justify-center gap-1.5"
            aria-hidden="true"
          >
            {WAVE_HEIGHTS.map((h, i) => (
              <span
                key={i}
                className={`w-1.5 rounded-full transition-colors ${
                  busy
                    ? "animate-wave-bar bg-navy"
                    : result?.verified
                    ? "bg-[#1E5238]"
                    : result && !result.verified
                    ? "bg-[#882531]"
                    : "bg-[#C7BFB1]"
                }`}
                style={{
                  height: `${Math.round(h * 56)}px`,
                  animationDelay: `${(i % 7) * 90}ms`,
                  animationDuration: `${0.75 + (i % 4) * 0.14}s`,
                }}
              />
            ))}
          </div>

          <div className="mt-4 flex items-center justify-between border-t border-border-warm pt-3 text-xs">
            <span className="font-medium text-stone">
              {busy
                ? "Listening & comparing voiceprint…"
                : result
                ? result.note
                : hasEnrolledVoice
                ? "Ready for optional 3-second desk check"
                : "No voice backup enrolled for this student"}
            </span>
            <span className="font-mono font-semibold text-navy">
              {busy
                ? "Scanning"
                : result
                ? `${result.confidence_score.toFixed(1)}%`
                : hasEnrolledVoice
                ? "Ready"
                : "—"}
            </span>
          </div>
        </div>

        {error ? (
          <div className="mt-4 flex items-start gap-2 rounded-xl border border-[#E8C5CA] bg-[#FBF0F1] px-3.5 py-2.5 text-xs text-[#882531]">
            <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0" />
            <span>{error}</span>
          </div>
        ) : result ? (
          <div
            className={`mt-4 flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-xs ${
              result.verified
                ? "border-[#C9DFD2] bg-[#EBF3EE] text-[#1E5238]"
                : "border-[#EFD9AF] bg-[#FDF5E7] text-[#8A5A12]"
            }`}
          >
            <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0" />
            <span>
              Similarity <strong className="font-mono">{result.similarity.toFixed(3)}</strong>{" "}
              (threshold <span className="font-mono">{result.threshold.toFixed(2)}</span>).{" "}
              {result.verified
                ? "Ready to mark Voice Verified."
                : "You can retry or record a Manual override instead."}
            </span>
          </div>
        ) : (
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-border-warm bg-canvas px-3.5 py-2.5 text-xs text-stone">
            <ShieldCheck className="h-4 w-4 shrink-0 text-navy" />
            <span>
              {USE_MOCK_ML
                ? "Preview mode active — enable live ML API for MFCC voice checks."
                : hasEnrolledVoice
                ? "Secondary fallback only (MFCC cosine check against enrolled sample)."
                : "Ask the student to enroll a voice backup in /student, or mark Manual below."}
            </span>
          </div>
        )}

        <input
          ref={fileRef}
          type="file"
          accept="audio/wav,audio/x-wav,audio/flac,audio/ogg,.wav,.flac,.ogg"
          className="hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void runVerification(f);
            e.target.value = "";
          }}
        />

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2">
          {!USE_MOCK_ML && hasEnrolledVoice ? (
            <>
              <button
                type="button"
                disabled={busy}
                onClick={() => fileRef.current?.click()}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-border-warm px-3.5 text-xs font-semibold text-ink transition hover:bg-canvas disabled:opacity-50"
              >
                <Upload className="h-3.5 w-3.5" />
                Upload WAV
              </button>
              <button
                type="button"
                disabled={busy}
                onClick={handleRecordAndVerify}
                className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full border border-navy bg-[#EDF2F7] px-4 text-xs font-semibold text-navy transition hover:bg-[#E1EBF5] disabled:opacity-50"
              >
                {busy ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Mic className="h-3.5 w-3.5" />
                )}
                {busy ? "Recording…" : "Record 3s"}
              </button>
            </>
          ) : null}

          {result?.verified ? (
            <button
              type="button"
              onClick={() => onConfirm(student.id, "voice_present")}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-[#1E5238] px-5 text-xs font-semibold text-[#FAF8F5] transition hover:brightness-110"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark Voice Verified
            </button>
          ) : (
            <button
              type="button"
              onClick={() => onConfirm(student.id, "manual_present")}
              className="inline-flex min-h-[42px] items-center gap-1.5 rounded-full bg-navy px-5 text-xs font-semibold text-[#FAF8F5] transition hover:brightness-110"
            >
              <CheckCircle2 className="h-3.5 w-3.5" />
              Mark Present (Manual)
            </button>
          )}
        </div>
      </div>
    </div>
  );
}

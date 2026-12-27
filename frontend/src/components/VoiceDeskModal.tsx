"use client";

import { useEffect, useState } from "react";
import { CheckCircle2, Mic, ShieldCheck, X } from "lucide-react";
import type { Student } from "@/data/demo";

interface VoiceDeskModalProps {
  student: Student | null;
  onClose: () => void;
  onConfirm: (studentId: string) => void;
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
  const [listening, setListening] = useState(true);

  useEffect(() => {
    if (!student) return;
    setListening(true);
    const t = window.setTimeout(() => setListening(false), 1800);
    return () => window.clearTimeout(t);
  }, [student]);

  if (!student) return null;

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
        <p className="font-mono text-xs text-stone">{student.rollNo}</p>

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
                  listening
                    ? "animate-wave-bar bg-navy"
                    : "bg-[#1E5238]"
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
              {listening
                ? "Listening for roll-call phrase..."
                : "Phrase matched · “Present, Ma’am”"}
            </span>
            <span className="font-mono font-semibold text-navy">
              {listening ? "Scanning" : `${student.voiceMatchScore}%`}
            </span>
          </div>
        </div>

        <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#C9DFD2] bg-[#EBF3EE] px-3.5 py-2.5 text-xs text-[#1E5238]">
          <ShieldCheck className="h-4 w-4 shrink-0" />
          <span>
            {listening
              ? "Analyzing pitch contour & room acoustics (preview simulation)."
              : "Liveness check passed · Ready to mark student as Manual override."}
          </span>
        </div>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={() => {
              setListening(true);
              window.setTimeout(() => setListening(false), 1400);
            }}
            className="min-h-[44px] rounded-full border border-border-warm px-4 text-xs font-semibold text-ink transition hover:bg-canvas"
          >
            Replay Sample
          </button>
          <button
            type="button"
            onClick={() => onConfirm(student.id)}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-navy px-5 text-xs font-semibold text-[#FAF8F5] transition hover:brightness-110"
          >
            <CheckCircle2 className="h-3.5 w-3.5" />
            Mark Present (Manual)
          </button>
        </div>
      </div>
    </div>
  );
}

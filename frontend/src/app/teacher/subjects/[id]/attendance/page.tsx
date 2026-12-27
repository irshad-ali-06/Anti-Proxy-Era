"use client";

import { use, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Camera,
  CheckCircle2,
  Film,
  Mic,
  RotateCcw,
  Save,
  Sparkles,
  Trash2,
  Upload,
} from "lucide-react";
import { PortalHeader } from "@/components/PortalHeader";
import { StatusPill } from "@/components/StatusPill";
import { VoiceDeskModal } from "@/components/VoiceDeskModal";
import { useLedger } from "@/context/LedgerContext";
import {
  AttendanceStatus,
  computeStudentOverallStats,
  computeStudentSubjectStats,
  createSampleCaptureDataUrl,
  DEFAULT_ABSENT_IDS,
  formatPct,
  formatShortDate,
  getEnrolledStudents,
  type Student,
} from "@/data/demo";

interface CaptureAsset {
  id: string;
  name: string;
  url: string;
  kind: "photo" | "video";
}

function buildInitialDraftStatuses(
  roster: Student[]
): Record<string, AttendanceStatus> {
  const map: Record<string, AttendanceStatus> = {};
  for (const s of roster) {
    map[s.id] = DEFAULT_ABSENT_IDS.includes(s.id) ? "absent" : "present_ai";
  }
  return map;
}

export default function TakeAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { subjects, students, recordSession, showToast } = useLedger();
  const subject = subjects.find((s) => s.id === id) ?? subjects[0];
  const roster = useMemo(
    () => getEnrolledStudents(subject, students),
    [subject, students]
  );

  const [step, setStep] = useState<1 | 2>(1);
  const [captureMode, setCaptureMode] = useState<"photos" | "video">(
    subject.type === "Lab" ? "video" : "photos"
  );
  const [sessionDate, setSessionDate] = useState("2026-12-27");
  const [photos, setPhotos] = useState<CaptureAsset[]>([]);
  const [videoAsset, setVideoAsset] = useState<CaptureAsset | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saved, setSaved] = useState(false);

  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>(
    () => buildInitialDraftStatuses(roster)
  );
  const [voiceStudent, setVoiceStudent] = useState<Student | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  const hasMedia = captureMode === "photos" ? photos.length > 0 : Boolean(videoAsset);

  const addPhotoFiles = (files: FileList | null) => {
    if (!files) return;
    const remaining = Math.max(0, 8 - photos.length);
    const chosen = Array.from(files).slice(0, remaining);
    const next: CaptureAsset[] = chosen.map((f, idx) => ({
      id: `${Date.now()}-${idx}`,
      name: f.name,
      url: URL.createObjectURL(f),
      kind: "photo",
    }));
    setPhotos((prev) => [...prev, ...next]);
  };

  const setVideoFile = (files: FileList | null) => {
    const f = files?.[0];
    if (!f) return;
    setVideoAsset({
      id: `${Date.now()}`,
      name: f.name,
      url: URL.createObjectURL(f),
      kind: "video",
    });
  };

  const loadSample = () => {
    if (captureMode === "photos") {
      setPhotos([
        {
          id: "sample-1",
          name: "Hall-A-front-row.png",
          url: createSampleCaptureDataUrl("photo", 0),
          kind: "photo",
        },
        {
          id: "sample-2",
          name: "Hall-A-mid-tier.png",
          url: createSampleCaptureDataUrl("photo", 1),
          kind: "photo",
        },
        {
          id: "sample-3",
          name: "Hall-A-back-row.png",
          url: createSampleCaptureDataUrl("photo", 2),
          kind: "photo",
        },
      ]);
    } else {
      setVideoAsset({
        id: "sample-vid",
        name: "Lab-sweep-15s.mp4",
        url: createSampleCaptureDataUrl("video", 0),
        kind: "video",
      });
    }
  };

  const handleRunRecognition = () => {
    setScanning(true);
    setSaved(false);
    window.setTimeout(() => {
      setStatuses(buildInitialDraftStatuses(roster));
      setScanning(false);
      setStep(2);
    }, 1200);
  };

  const counts = useMemo(() => {
    let ai = 0;
    let manual = 0;
    let medical = 0;
    let fest = 0;
    let absent = 0;
    for (const s of roster) {
      const st = statuses[s.id] ?? "absent";
      if (st === "present_ai") ai++;
      else if (st === "manual") manual++;
      else if (st === "medical") medical++;
      else if (st === "fest") fest++;
      else absent++;
    }
    return {
      ai,
      overrides: manual + medical + fest,
      presentTotal: ai + manual + medical + fest,
      absent,
    };
  }, [roster, statuses]);

  const setStudentStatus = (studentId: string, status: AttendanceStatus) => {
    setStatuses((prev) => ({ ...prev, [studentId]: status }));
    setSaved(false);
  };

  const handleSaveSession = () => {
    recordSession(subject.id, sessionDate, formatShortDate(sessionDate), statuses);
    setSaved(true);
    showToast(
      `Saved ${subject.code} session · ${counts.presentTotal}/${roster.length} present.`,
      {
        actionLabel: "Open Report",
        actionHref: `/teacher/subjects/${subject.id}/report`,
      }
    );
  };

  return (
    <div className="min-h-screen bg-canvas pb-28">
      <PortalHeader
        role="teacher"
        backHref="/teacher"
        backLabel="All Subjects"
      />

      <main className="mx-auto max-w-5xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Page title & step indicator */}
        <div className="flex flex-col gap-4 border-b border-border-warm pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <div className="flex items-center gap-2.5">
              <span className="font-mono text-xs font-semibold tracking-[0.08em] text-navy">
                {subject.code}
              </span>
              <span className="text-[#C8C0B2]">·</span>
              <span className="text-xs font-medium text-stone">
                {subject.type} · {subject.semester}
              </span>
            </div>
            <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-ink sm:text-[38px]">
              {subject.title}
            </h1>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <label className="inline-flex min-h-[42px] items-center gap-2 rounded-full border border-border-warm bg-surface px-3.5 text-xs font-medium text-stone">
              <Calendar className="h-3.5 w-3.5" />
              <input
                type="date"
                value={sessionDate}
                onChange={(e) => setSessionDate(e.target.value)}
                className="bg-transparent font-mono text-xs text-ink outline-none"
              />
            </label>

            <div className="inline-flex items-center gap-1 rounded-full border border-border-warm bg-surface p-1 text-xs font-semibold">
              <button
                type="button"
                onClick={() => setStep(1)}
                className={`rounded-full px-3 py-1.5 transition ${
                  step === 1 ? "bg-navy text-[#FAF8F5]" : "text-stone hover:text-ink"
                }`}
              >
                1. Capture
              </button>
              <button
                type="button"
                onClick={() => setStep(2)}
                className={`rounded-full px-3 py-1.5 transition ${
                  step === 2 ? "bg-navy text-[#FAF8F5]" : "text-stone hover:text-ink"
                }`}
              >
                2. Review
              </button>
            </div>
          </div>
        </div>

        {/* STEP 1 — CAPTURE */}
        {step === 1 ? (
          <section className="mt-8 space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              {/* Segmented mode switcher */}
              <div className="inline-flex rounded-full border border-border-warm bg-[#EFECE5] p-1">
                <button
                  type="button"
                  onClick={() => setCaptureMode("photos")}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
                    captureMode === "photos"
                      ? "bg-surface text-ink shadow-xs"
                      : "text-stone hover:text-ink"
                  }`}
                >
                  <Camera className="h-4 w-4" />
                  Classroom Photos (Up to 8)
                </button>
                <button
                  type="button"
                  onClick={() => setCaptureMode("video")}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
                    captureMode === "video"
                      ? "bg-surface text-ink shadow-xs"
                      : "text-stone hover:text-ink"
                  }`}
                >
                  <Film className="h-4 w-4" />
                  Lab Video (15s Clip)
                </button>
              </div>

              <button
                type="button"
                onClick={loadSample}
                className="inline-flex min-h-[40px] items-center justify-center gap-1.5 rounded-full border border-border-warm bg-surface px-4 text-xs font-semibold text-navy transition hover:border-[#C5D1E0] hover:bg-[#F3F6FA]"
              >
                <Sparkles className="h-3.5 w-3.5" />
                Load Sample {captureMode === "photos" ? "Photos" : "Clip"}
              </button>
            </div>

            {/* Drop zone + scanning animation */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (captureMode === "photos") addPhotoFiles(e.dataTransfer.files);
                else setVideoFile(e.dataTransfer.files);
              }}
              className={`editorial-card relative overflow-hidden rounded-3xl border-2 border-dashed p-6 text-center transition sm:p-9 ${
                dragging
                  ? "border-navy bg-[#F0F4F8]"
                  : "border-[#D6CFC2] bg-surface"
              }`}
            >
              {/* AI Scanning overlay */}
              {scanning ? (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#142338]/90 px-6 text-[#FAF8F5] backdrop-blur-xs">
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-24 animate-scan-sweep bg-gradient-to-b from-transparent via-[#8AC7A3]/35 to-transparent" />
                  <Sparkles className="h-8 w-8 text-[#A6D8BB]" />
                  <p className="mt-4 font-display text-2xl font-medium">
                    Running AI Recognition…
                  </p>
                  <p className="mt-1.5 font-mono text-xs tracking-wide text-[#CBD6E2]">
                    Aligning faces · Checking liveness · Matching {roster.length} enrolled profiles
                  </p>
                </div>
              ) : null}

              <input
                ref={photoInputRef}
                type="file"
                accept="image/*"
                multiple
                className="hidden"
                onChange={(e) => addPhotoFiles(e.target.files)}
              />
              <input
                ref={videoInputRef}
                type="file"
                accept="video/*"
                capture="environment"
                className="hidden"
                onChange={(e) => setVideoFile(e.target.files)}
              />

              <div className="mx-auto grid h-14 w-14 place-items-center rounded-2xl border border-border-warm bg-canvas text-navy">
                {captureMode === "photos" ? (
                  <Upload className="h-6 w-6" strokeWidth={1.75} />
                ) : (
                  <Film className="h-6 w-6" strokeWidth={1.75} />
                )}
              </div>

              <h2 className="mt-4 font-display text-2xl font-medium text-ink">
                {captureMode === "photos"
                  ? "Drop classroom photos here"
                  : "Upload a 15-second lab pan clip"}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-stone">
                {captureMode === "photos"
                  ? "Capture front, mid, and back rows from your phone or upload up to 8 clear frames."
                  : "Record a steady panoramic sweep across lab benches in good lighting."}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    captureMode === "photos"
                      ? photoInputRef.current?.click()
                      : videoInputRef.current?.click()
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#D4CCC0] bg-canvas px-5 text-xs font-semibold text-ink transition hover:bg-[#EFECE4]"
                >
                  <Camera className="h-4 w-4" />
                  {captureMode === "photos"
                    ? `Choose Photos (${photos.length}/8)`
                    : videoAsset
                    ? "Replace Video"
                    : "Choose or Record Video"}
                </button>
              </div>

              {/* Previews */}
              {captureMode === "photos" && photos.length > 0 ? (
                <div className="mt-8 grid grid-cols-2 gap-3 text-left sm:grid-cols-3 md:grid-cols-4">
                  {photos.map((photo) => (
                    <div
                      key={photo.id}
                      className="group relative overflow-hidden rounded-xl border border-border-warm bg-canvas"
                    >
                      <img
                        src={photo.url}
                        alt={photo.name}
                        className="aspect-[16/10] w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() =>
                          setPhotos((prev) => prev.filter((p) => p.id !== photo.id))
                        }
                        aria-label={`Remove ${photo.name}`}
                        className="absolute right-1.5 top-1.5 grid h-7 w-7 place-items-center rounded-full bg-[#18181B]/75 text-white transition hover:bg-[#882531]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                      <p className="truncate px-2.5 py-1.5 font-mono text-[10px] text-stone">
                        {photo.name}
                      </p>
                    </div>
                  ))}
                </div>
              ) : null}

              {captureMode === "video" && videoAsset ? (
                <div className="mx-auto mt-8 max-w-md overflow-hidden rounded-2xl border border-border-warm bg-canvas text-left">
                  {videoAsset.url.startsWith("data:image/") ? (
                    <img
                      src={videoAsset.url}
                      alt={videoAsset.name}
                      className="aspect-video w-full object-cover"
                    />
                  ) : (
                    <video
                      src={videoAsset.url}
                      controls
                      className="aspect-video w-full bg-black object-cover"
                    />
                  )}
                  <div className="flex items-center justify-between px-3.5 py-2.5">
                    <span className="truncate font-mono text-xs text-stone">
                      {videoAsset.name}
                    </span>
                    <button
                      type="button"
                      onClick={() => setVideoAsset(null)}
                      className="inline-flex items-center gap-1 text-xs font-medium text-[#882531] hover:underline"
                    >
                      <Trash2 className="h-3.5 w-3.5" />
                      Remove
                    </button>
                  </div>
                </div>
              ) : null}
            </div>

            {/* Run AI CTA */}
            <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-border-warm bg-surface px-5 py-4 sm:flex-row">
              <p className="text-sm text-stone">
                {hasMedia
                  ? captureMode === "photos"
                    ? `${photos.length} classroom frame${photos.length > 1 ? "s" : ""} staged for recognition.`
                    : `Lab clip ready for frame-by-frame matching.`
                  : "Upload a photo/clip — or use Sample Preview — to launch recognition."}
              </p>
              <button
                type="button"
                disabled={scanning}
                onClick={handleRunRecognition}
                className="inline-flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-[#FAF8F5] shadow-sm transition hover:brightness-110 disabled:opacity-60 sm:w-auto"
              >
                <Sparkles className="h-4 w-4" />
                Run AI Recognition
              </button>
            </div>
          </section>
        ) : (
          /* STEP 2 — REVIEW & OVERRIDES */
          <section className="mt-7 space-y-5">
            {/* Summary strip */}
            <div className="editorial-card flex flex-col gap-4 rounded-2xl px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
                <span className="font-display text-xl font-medium text-ink sm:text-2xl">
                  <span className="font-mono text-lg text-[#1E5238] sm:text-xl">
                    {counts.ai} / {roster.length}
                  </span>{" "}
                  Detected by AI
                </span>
                <span className="text-border-warm">|</span>
                <span className="font-mono text-sm font-medium text-[#882531]">
                  {counts.absent} Absent
                </span>
                {counts.overrides > 0 ? (
                  <>
                    <span className="text-border-warm">|</span>
                    <span className="font-mono text-sm font-medium text-navy">
                      {counts.overrides} Overridden
                    </span>
                  </>
                ) : null}
              </div>

              <button
                type="button"
                onClick={() => setStep(1)}
                className="inline-flex min-h-[38px] items-center justify-center gap-1.5 rounded-full border border-border-warm px-3.5 text-xs font-medium text-stone transition hover:bg-canvas hover:text-ink"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Re-capture Media
              </button>
            </div>

            {/* Student review list */}
            <div className="editorial-card overflow-hidden rounded-2xl">
              <div className="hidden grid-cols-[100px_1.5fr_88px_88px_72px_130px_230px] items-center gap-3 border-b border-border-warm bg-[#F5F2EC] px-5 py-3 text-[11px] font-semibold uppercase tracking-[0.12em] text-stone lg:grid">
                <span>Roll No</span>
                <span>Student</span>
                <span className="text-right">Subject %</span>
                <span className="text-right">Overall %</span>
                <span className="text-right">AI Conf</span>
                <span>Status</span>
                <span className="text-right">Quick Override</span>
              </div>

              <div className="divide-y divide-border-warm">
                {roster.length === 0 ? (
                  <p className="px-6 py-10 text-center text-sm text-stone">
                    No students enrolled in {subject.code} yet. Share join code{" "}
                    <span className="font-mono font-semibold text-navy">
                      {subject.joinCode}
                    </span>{" "}
                    or add students from the Report page.
                  </p>
                ) : null}
                {roster.map((student) => {
                  const status = statuses[student.id] ?? "absent";
                  const subjStats = computeStudentSubjectStats(subject, student.id);
                  const overallStats = computeStudentOverallStats(subjects, student.id);
                  const wasDefaultAbsent = DEFAULT_ABSENT_IDS.includes(student.id);
                  const showOverrides = status === "absent" || wasDefaultAbsent;

                  return (
                    <div
                      key={student.id}
                      className={`grid grid-cols-1 gap-3 px-4 py-4 transition sm:px-5 lg:grid-cols-[100px_1.5fr_88px_88px_72px_130px_230px] lg:items-center ${
                        status === "absent" ? "bg-[#FDF7F8]" : "bg-surface"
                      }`}
                    >
                      {/* Roll No & Name (mobile stacked top) */}
                      <div className="flex items-baseline justify-between lg:contents">
                        <span className="font-mono text-xs font-semibold text-navy">
                          {student.rollNo}
                        </span>
                        <span className="lg:hidden">
                          <StatusPill status={status} />
                        </span>
                        <div className="hidden lg:block">
                          <p className="text-sm font-medium text-ink">{student.name}</p>
                        </div>
                      </div>

                      <p className="text-sm font-medium text-ink lg:hidden">
                        {student.name}
                      </p>

                      {/* Numeric stats */}
                      <div className="flex items-center gap-5 text-xs lg:contents">
                        <div className="flex items-baseline gap-1.5 lg:justify-end">
                          <span className="text-stone lg:hidden">Subj</span>
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              subjStats.percentage < 75 ? "text-[#882531]" : "text-ink"
                            }`}
                          >
                            {formatPct(subjStats.percentage)}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 lg:justify-end">
                          <span className="text-stone lg:hidden">Overall</span>
                          <span
                            className={`font-mono text-xs font-medium tabular-nums ${
                              overallStats.percentage < 75
                                ? "text-[#882531]"
                                : "text-stone"
                            }`}
                          >
                            {formatPct(overallStats.percentage)}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 lg:justify-end">
                          <span className="text-stone lg:hidden">AI</span>
                          <span className="font-mono text-xs tabular-nums text-stone">
                            {status === "present_ai"
                              ? `${student.baseAiConfidence}%`
                              : "—"}
                          </span>
                        </div>
                      </div>

                      {/* Desktop status badge */}
                      <div className="hidden lg:block">
                        <StatusPill status={status} />
                      </div>

                      {/* Override controls */}
                      <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                        {showOverrides ? (
                          <>
                            {(
                              [
                                ["manual", "Manual"],
                                ["medical", "Medical"],
                                ["fest", "Fest"],
                              ] as const
                            ).map(([val, label]) => {
                              const active = status === val;
                              return (
                                <button
                                  key={val}
                                  type="button"
                                  onClick={() =>
                                    setStudentStatus(
                                      student.id,
                                      active ? "absent" : val
                                    )
                                  }
                                  className={`min-h-[34px] rounded-full border px-2.5 text-[11px] font-semibold transition ${
                                    active
                                      ? "border-navy bg-navy text-[#FAF8F5]"
                                      : "border-border-warm bg-surface text-stone hover:border-[#C7BFAE] hover:text-ink"
                                  }`}
                                >
                                  {label}
                                </button>
                              );
                            })}
                            <button
                              type="button"
                              onClick={() => setVoiceStudent(student)}
                              title="Open voice verification desk"
                              aria-label={`Verify ${student.name} by voice`}
                              className="grid h-[34px] w-[34px] place-items-center rounded-full border border-border-warm bg-surface text-navy transition hover:border-navy hover:bg-[#EDF2F7]"
                            >
                              <Mic className="h-3.5 w-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            onClick={() => setStudentStatus(student.id, "absent")}
                            className="text-[11px] font-medium text-stone transition hover:text-[#882531]"
                          >
                            Mark absent
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </section>
        )}
      </main>

      {/* Sticky bottom bar on Step 2 */}
      {step === 2 ? (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-border-warm bg-canvas/95 backdrop-blur-md">
          <div className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3.5 sm:px-6">
            <div className="text-sm">
              <span className="font-mono font-semibold text-ink">
                {counts.presentTotal} / {roster.length}
              </span>{" "}
              <span className="text-stone">
                counted present ({counts.ai} AI · {counts.overrides} override
                {counts.overrides === 1 ? "" : "s"})
              </span>
            </div>

            <button
              type="button"
              onClick={handleSaveSession}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-[#FAF8F5] shadow-md transition hover:brightness-110"
            >
              {saved ? (
                <>
                  <CheckCircle2 className="h-4 w-4 text-[#93D8B0]" />
                  Session Saved
                </>
              ) : (
                <>
                  <Save className="h-4 w-4" />
                  Save Session
                </>
              )}
            </button>
          </div>
        </div>
      ) : null}

      <VoiceDeskModal
        student={voiceStudent}
        onClose={() => setVoiceStudent(null)}
        onConfirm={(studentId) => {
          setStudentStatus(studentId, "manual");
          setVoiceStudent(null);
          const s = roster.find((x) => x.id === studentId);
          if (s) showToast(`Voice verified — ${s.name} marked Manual.`);
        }}
      />
    </div>
  );
}

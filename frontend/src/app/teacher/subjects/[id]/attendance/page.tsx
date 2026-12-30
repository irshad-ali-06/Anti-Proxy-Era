"use client";

import { use, useEffect, useMemo, useRef, useState } from "react";
import {
  Calendar,
  Camera,
  CheckCircle2,
  Film,
  Loader2,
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
  checkMlHealth,
  runAttendanceRecognitionDetailed,
  USE_MOCK_ML,
  type MlHealthStatus,
} from "@/lib/ml-client";
import {
  AttendanceStatus,
  computeStudentOverallStats,
  computeStudentSubjectStats,
  createSampleCaptureDataUrl,
  formatPct,
  type UserProfile,
} from "@/lib/types";

interface CaptureAsset {
  id: string;
  name: string;
  url: string;
  file?: File;
  kind: "photo" | "video";
}

export default function TakeAttendancePage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const { subjects, loadingAuth, loadingData, saveAttendanceSession, showToast } =
    useLedger();
  const subject = subjects.find((s) => s.id === id);

  const [step, setStep] = useState<1 | 2>(1);
  const [captureMode, setCaptureMode] = useState<"photo" | "video">("photo");
  const [sessionDate, setSessionDate] = useState(() =>
    new Date().toISOString().slice(0, 10)
  );
  const [photos, setPhotos] = useState<CaptureAsset[]>([]);
  const [videoAsset, setVideoAsset] = useState<CaptureAsset | null>(null);
  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [scanMeta, setScanMeta] = useState<{
    facesDetected: number;
    framesAnalyzed: number;
    filteredBlurryFrames: number;
    enrolledCount: number;
    model: string;
    warnings: string[];
  } | null>(null);
  const [mlHealth, setMlHealth] = useState<MlHealthStatus | null>(null);

  const [statuses, setStatuses] = useState<Record<string, AttendanceStatus>>({});
  const [confidences, setConfidences] = useState<Record<string, number | null>>({});
  const [defaultAbsentIds, setDefaultAbsentIds] = useState<string[]>([]);
  const [voiceStudent, setVoiceStudent] = useState<UserProfile | null>(null);

  const photoInputRef = useRef<HTMLInputElement>(null);
  const videoInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let active = true;
    void checkMlHealth().then((status) => {
      if (active) setMlHealth(status);
    });
    return () => {
      active = false;
    };
  }, []);

  const roster = subject?.enrolledStudents ?? [];
  const hasMedia =
    captureMode === "photo" ? photos.length > 0 : Boolean(videoAsset);

  const addPhotoFiles = (files: FileList | null) => {
    if (!files) return;
    const remaining = Math.max(0, 8 - photos.length);
    const chosen = Array.from(files).slice(0, remaining);
    const next: CaptureAsset[] = chosen.map((f, idx) => ({
      id: `${Date.now()}-${idx}`,
      name: f.name,
      url: URL.createObjectURL(f),
      file: f,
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
      file: f,
      kind: "video",
    });
  };

  const loadSample = () => {
    if (captureMode === "photo") {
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

  const handleRunRecognition = async () => {
    if (!subject) return;
    setError(null);
    setScanning(true);
    setSaved(false);
    try {
      const files =
        captureMode === "photo"
          ? photos.map((p) => p.file).filter((f): f is File => Boolean(f))
          : videoAsset?.file
          ? [videoAsset.file]
          : [];

      const detailed = await runAttendanceRecognitionDetailed({
        subjectId: subject.id,
        mode: captureMode,
        roster,
        files,
      });

      const nextStatuses: Record<string, AttendanceStatus> = {};
      const nextConf: Record<string, number | null> = {};
      const absents: string[] = [];

      for (const r of detailed.results) {
        if (r.detected) {
          nextStatuses[r.studentId] = "present";
          nextConf[r.studentId] = r.confidenceScore;
        } else {
          nextStatuses[r.studentId] = "absent";
          nextConf[r.studentId] = null;
          absents.push(r.studentId);
        }
      }

      setScanMeta({
        facesDetected: detailed.facesDetected,
        framesAnalyzed: detailed.framesAnalyzed,
        filteredBlurryFrames: detailed.filteredBlurryFrames,
        enrolledCount: detailed.enrolledCount,
        model: detailed.model,
        warnings: detailed.warnings,
      });
      setStatuses(nextStatuses);
      setConfidences(nextConf);
      setDefaultAbsentIds(absents);
      setStep(2);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Recognition failed.");
    } finally {
      setScanning(false);
    }
  };

  const counts = useMemo(() => {
    let ai = 0;
    let manual = 0;
    let medical = 0;
    let fest = 0;
    let absent = 0;
    for (const s of roster) {
      const st = statuses[s.id] ?? "absent";
      if (st === "present") ai++;
      else if (st === "manual_present" || st === "voice_present") manual++;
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

  const handleSaveSession = async () => {
    if (!subject) return;
    setError(null);
    setSaving(true);
    try {
      const entries = roster.map((s) => {
        const status = statuses[s.id] ?? "absent";
        return {
          studentId: s.id,
          status,
          confidenceScore: status === "present" ? (confidences[s.id] ?? null) : null,
          overrideNote:
            status === "manual_present" ||
            status === "voice_present" ||
            status === "medical" ||
            status === "fest"
              ? `Marked ${status.replace("_", " ")} during session review`
              : null,
        };
      });

      const res = await saveAttendanceSession({
        subjectId: subject.id,
        sessionDate,
        mode: captureMode,
        entries,
      });

      if (!res.ok) {
        setError(res.error ?? "Could not save session.");
        return;
      }

      setSaved(true);
      showToast(
        `Saved ${subject.code} session · ${counts.presentTotal}/${roster.length} present.`,
        {
          actionLabel: "Open Report",
          actionHref: `/teacher/subjects/${subject.id}/report`,
        }
      );
    } finally {
      setSaving(false);
    }
  };

  if (loadingAuth || loadingData) {
    return (
      <div className="min-h-screen bg-canvas">
        <PortalHeader role="teacher" backHref="/teacher" backLabel="All Subjects" />
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-stone">
          <Loader2 className="h-4 w-4 animate-spin text-navy" />
          Loading subject roster…
        </div>
      </div>
    );
  }

  if (!subject) {
    return (
      <div className="min-h-screen bg-canvas">
        <PortalHeader role="teacher" backHref="/teacher" backLabel="All Subjects" />
        <div className="mx-auto max-w-xl px-4 py-20 text-center">
          <h1 className="font-display text-3xl font-medium text-ink">
            Subject not found
          </h1>
          <p className="mt-2 text-sm text-stone">
            Return to your Teacher dashboard to select a valid subject.
          </p>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas pb-28">
      <PortalHeader role="teacher" backHref="/teacher" backLabel="All Subjects" />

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
                {subject.class_type === "lab" ? "Lab" : "Lecture"} ·{" "}
                {roster.length} enrolled
              </span>
              {!USE_MOCK_ML && mlHealth !== null ? (
                <span
                  className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 font-mono text-[10px] font-semibold ${
                    mlHealth.online
                      ? "border-[#C9DFD2] bg-[#EBF3EE] text-[#1E5238]"
                      : "border-[#E8C5CA] bg-[#FBF0F1] text-[#882531]"
                  }`}
                >
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      mlHealth.online ? "bg-[#1E5238]" : "bg-[#882531]"
                    }`}
                  />
                  {mlHealth.online ? `AI Ready · ${mlHealth.model ?? "SFace"}` : "ML Offline"}
                </span>
              ) : null}
            </div>
            <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-ink sm:text-[38px]">
              {subject.name}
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

        {error ? (
          <p className="mt-5 rounded-xl border border-[#E8C5CA] bg-[#FBF0F1] px-4 py-3 text-xs font-medium text-[#882531]">
            {error}
          </p>
        ) : null}

        {/* STEP 1 — CAPTURE */}
        {step === 1 ? (
          <section className="mt-8 space-y-6">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="inline-flex rounded-full border border-border-warm bg-[#EFECE5] p-1">
                <button
                  type="button"
                  onClick={() => setCaptureMode("photo")}
                  className={`inline-flex min-h-[40px] items-center gap-2 rounded-full px-4 text-xs font-semibold transition sm:text-sm ${
                    captureMode === "photo"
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
                Load Sample {captureMode === "photo" ? "Photos" : "Clip"}
              </button>
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragging(false);
                if (captureMode === "photo") addPhotoFiles(e.dataTransfer.files);
                else setVideoFile(e.dataTransfer.files);
              }}
              className={`editorial-card relative overflow-hidden rounded-3xl border-2 border-dashed p-6 text-center transition sm:p-9 ${
                dragging
                  ? "border-navy bg-[#F0F4F8]"
                  : "border-[#D6CFC2] bg-surface"
              }`}
            >
              {scanning ? (
                <div className="absolute inset-0 z-20 flex flex-col items-center justify-center bg-[#142338]/90 px-6 text-[#FAF8F5] backdrop-blur-xs">
                  <div className="pointer-events-none absolute inset-x-0 top-0 h-24 animate-scan-sweep bg-gradient-to-b from-transparent via-[#8AC7A3]/35 to-transparent" />
                  <Sparkles className="h-8 w-8 text-[#A6D8BB]" />
                  <p className="mt-4 font-display text-2xl font-medium">
                    Running AI Recognition…
                  </p>
                  <p className="mt-1.5 font-mono text-xs tracking-wide text-[#CBD6E2]">
                    {USE_MOCK_ML ? "Simulated ML preview" : "Connecting to ML API"} ·
                    Matching {roster.length} enrolled profile
                    {roster.length === 1 ? "" : "s"}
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
                {captureMode === "photo" ? (
                  <Upload className="h-6 w-6" strokeWidth={1.75} />
                ) : (
                  <Film className="h-6 w-6" strokeWidth={1.75} />
                )}
              </div>

              <h2 className="mt-4 font-display text-2xl font-medium text-ink">
                {captureMode === "photo"
                  ? "Drop classroom photos here"
                  : "Upload a 15-second lab pan clip"}
              </h2>
              <p className="mx-auto mt-1.5 max-w-md text-sm text-stone">
                {captureMode === "photo"
                  ? "Capture front, mid, and back rows from your phone or upload up to 8 clear frames."
                  : "Record a steady panoramic sweep across lab benches in good lighting."}
              </p>

              <div className="mt-6 flex flex-wrap justify-center gap-3">
                <button
                  type="button"
                  onClick={() =>
                    captureMode === "photo"
                      ? photoInputRef.current?.click()
                      : videoInputRef.current?.click()
                  }
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-[#D4CCC0] bg-canvas px-5 text-xs font-semibold text-ink transition hover:bg-[#EFECE4]"
                >
                  <Camera className="h-4 w-4" />
                  {captureMode === "photo"
                    ? `Choose Photos (${photos.length}/8)`
                    : videoAsset
                    ? "Replace Video"
                    : "Choose or Record Video"}
                </button>
              </div>

              {captureMode === "photo" && photos.length > 0 ? (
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

            <div className="flex flex-col items-center justify-between gap-3 rounded-2xl border border-border-warm bg-surface px-5 py-4 sm:flex-row">
              <p className="text-sm text-stone">
                {roster.length === 0
                  ? `Enroll students using code ${subject.join_code} before taking attendance.`
                  : USE_MOCK_ML
                  ? hasMedia
                    ? `${captureMode === "photo" ? `${photos.length} frame(s)` : "Lab clip"} staged · Mock preview active.`
                    : "Upload media — or use Load Sample — then run recognition."
                  : mlHealth && !mlHealth.online
                  ? "ML server is offline at port 8000. Run ./start.sh to start live recognition."
                  : hasMedia
                  ? `${captureMode === "photo" ? `${photos.length} photo(s)` : "Lab clip"} staged · Live AI recognition ready.`
                  : "Upload real classroom photo(s) or a lab video clip to run recognition."}
              </p>
              <button
                type="button"
                disabled={scanning || roster.length === 0}
                onClick={handleRunRecognition}
                className="inline-flex min-h-[46px] w-full shrink-0 items-center justify-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-[#FAF8F5] shadow-sm transition hover:brightness-110 disabled:opacity-50 sm:w-auto"
              >
                <Sparkles className="h-4 w-4" />
                Run AI Recognition
              </button>
            </div>
          </section>
        ) : (
          /* STEP 2 — REVIEW & OVERRIDES */
          <section className="mt-7 space-y-5">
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

            {scanMeta ? (
              <div className="space-y-2">
                <p className="font-mono text-xs text-stone">
                  Analyzed {scanMeta.framesAnalyzed} frame
                  {scanMeta.framesAnalyzed === 1 ? "" : "s"}
                  {scanMeta.filteredBlurryFrames > 0
                    ? ` (${scanMeta.filteredBlurryFrames} blurry skipped)`
                    : ""}{" "}
                  · {scanMeta.facesDetected} face
                  {scanMeta.facesDetected === 1 ? "" : "s"} detected ·{" "}
                  {scanMeta.enrolledCount}/{roster.length} enrolled with
                  faceprints · {scanMeta.model}
                </p>
                {scanMeta.warnings.length > 0 ? (
                  <p className="rounded-xl border border-[#EFD9AF] bg-[#FDF5E7] px-4 py-2.5 text-xs font-medium text-[#8A5A12]">
                    {scanMeta.warnings.join(" ")}
                  </p>
                ) : null}
              </div>
            ) : null}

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
                      {subject.join_code}
                    </span>{" "}
                    or add students from the Report page.
                  </p>
                ) : null}

                {roster.map((student) => {
                  const status = statuses[student.id] ?? "absent";
                  const subjStats = computeStudentSubjectStats(subject, student.id);
                  const overallStats = computeStudentOverallStats(subjects, student.id);
                  const wasDefaultAbsent = defaultAbsentIds.includes(student.id);
                  const showOverrides = status === "absent" || wasDefaultAbsent;
                  const conf = confidences[student.id];

                  return (
                    <div
                      key={student.id}
                      className={`grid grid-cols-1 gap-3 px-4 py-4 transition sm:px-5 lg:grid-cols-[100px_1.5fr_88px_88px_72px_130px_230px] lg:items-center ${
                        status === "absent" ? "bg-[#FDF7F8]" : "bg-surface"
                      }`}
                    >
                      <div className="flex items-baseline justify-between lg:contents">
                        <span className="font-mono text-xs font-semibold text-navy">
                          {student.roll_no ?? "—"}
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

                      <div className="flex items-center gap-5 text-xs lg:contents">
                        <div className="flex items-baseline gap-1.5 lg:justify-end">
                          <span className="text-stone lg:hidden">Subj</span>
                          <span
                            className={`font-mono text-xs font-semibold tabular-nums ${
                              subjStats.total > 0 && subjStats.percentage < 75
                                ? "text-[#882531]"
                                : "text-ink"
                            }`}
                          >
                            {subjStats.total > 0
                              ? formatPct(subjStats.percentage)
                              : "—"}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 lg:justify-end">
                          <span className="text-stone lg:hidden">Overall</span>
                          <span
                            className={`font-mono text-xs font-medium tabular-nums ${
                              overallStats.total > 0 && overallStats.percentage < 75
                                ? "text-[#882531]"
                                : "text-stone"
                            }`}
                          >
                            {overallStats.total > 0
                              ? formatPct(overallStats.percentage)
                              : "—"}
                          </span>
                        </div>
                        <div className="flex items-baseline gap-1.5 lg:justify-end">
                          <span className="text-stone lg:hidden">AI</span>
                          <span className="font-mono text-xs tabular-nums text-stone">
                            {status === "present" && conf != null
                              ? `${Math.round(conf)}%`
                              : "—"}
                          </span>
                        </div>
                      </div>

                      <div className="hidden lg:block">
                        <StatusPill status={status} />
                      </div>

                      <div className="flex flex-wrap items-center gap-1.5 lg:justify-end">
                        {showOverrides ? (
                          <>
                            {(
                              [
                                ["manual_present", "Manual"],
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
              disabled={saving || roster.length === 0}
              onClick={handleSaveSession}
              className="inline-flex min-h-[46px] items-center justify-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-[#FAF8F5] shadow-md transition hover:brightness-110 disabled:opacity-55"
            >
              {saving ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : saved ? (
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
        onConfirm={(studentId, chosenStatus = "manual_present") => {
          setStudentStatus(studentId, chosenStatus);
          setVoiceStudent(null);
          const s = roster.find((x) => x.id === studentId);
          if (s) {
            showToast(
              chosenStatus === "voice_present"
                ? `Voice verified — ${s.name} marked Voice Verified.`
                : `Override applied — ${s.name} marked Manual.`
            );
          }
        }}
      />
    </div>
  );
}

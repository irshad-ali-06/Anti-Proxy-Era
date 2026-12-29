"use client";

import { useMemo, useRef, useState } from "react";
import {
  Camera,
  CheckCircle2,
  Loader2,
  Mic,
  Plus,
  ShieldCheck,
  Sparkles,
  Trash2,
  TriangleAlert,
  X,
} from "lucide-react";
import { PortalHeader } from "@/components/PortalHeader";
import { EligibilityPill } from "@/components/StatusPill";
import { useLedger } from "@/context/LedgerContext";
import {
  computeStudentOverallStats,
  computeStudentSubjectStats,
  formatPct,
} from "@/lib/types";

function samplePortraitDataUrl(angle: string, hue: string): string {
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 240 240">
    <rect width="240" height="240" fill="${hue}" />
    <rect x="24" y="20" width="192" height="168" rx="18" fill="none" stroke="rgba(239,227,201,0.48)" stroke-dasharray="10 8" stroke-width="2" />
    <circle cx="120" cy="84" r="30" fill="rgba(250,246,238,0.86)" />
    <path d="M64 176 C64 134, 176 134, 176 176 Z" fill="rgba(250,246,238,0.74)" />
    <text x="120" y="216" text-anchor="middle" font-family="ui-monospace, Menlo, monospace" font-size="12" fill="#EFE4CC" letter-spacing="1.2">${angle}</text>
  </svg>`;
  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

export default function StudentPortalPage() {
  const {
    profile,
    subjects,
    loadingAuth,
    loadingData,
    saveFaceEnrollment,
    joinClassByCode,
  } = useLedger();

  const [photos, setPhotos] = useState<string[]>([]);
  const [voiceEnabled, setVoiceEnabled] = useState<boolean>(true);
  const [savingFace, setSavingFace] = useState(false);
  const [justSaved, setJustSaved] = useState(false);

  const [joinOpen, setJoinOpen] = useState(false);
  const [joinCodeInput, setJoinCodeInput] = useState("");
  const [joining, setJoining] = useState(false);
  const [joinFeedback, setJoinFeedback] = useState<{
    kind: "error" | "info";
    text: string;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const overall = useMemo(
    () =>
      profile
        ? computeStudentOverallStats(subjects, profile.id)
        : { attended: 0, total: 0, percentage: 0 },
    [subjects, profile]
  );

  const subjectCards = useMemo(
    () =>
      profile
        ? subjects.map((subject) => ({
            subject,
            stats: computeStudentSubjectStats(subject, profile.id),
          }))
        : [],
    [subjects, profile]
  );

  const hasSessions = overall.total > 0;
  const isEligible = !hasSessions || overall.percentage >= 75;
  const neededFor75 = useMemo(() => {
    if (!hasSessions || overall.percentage >= 75) return 0;
    return Math.max(0, Math.ceil(3 * overall.total - 4 * overall.attended));
  }, [hasSessions, overall]);

  const handlePhotoUpload = (files: FileList | null) => {
    if (!files) return;
    const remaining = Math.max(0, 3 - photos.length);
    Array.from(files)
      .slice(0, remaining)
      .forEach((file) => {
        const reader = new FileReader();
        reader.onload = () => {
          if (typeof reader.result === "string") {
            setPhotos((prev) =>
              prev.length < 3 ? [...prev, reader.result as string] : prev
            );
            setJustSaved(false);
          }
        };
        reader.readAsDataURL(file);
      });
  };

  const handleLoadSampleEnrollment = () => {
    setPhotos([
      samplePortraitDataUrl("FRONT · NEUTRAL", "#4B252B"),
      samplePortraitDataUrl("LEFT · 15° TURN", "#3B282E"),
      samplePortraitDataUrl("RIGHT · 15° TURN", "#572B33"),
    ]);
    setJustSaved(false);
  };

  const handleSaveEnrollment = async () => {
    setSavingFace(true);
    try {
      const res = await saveFaceEnrollment({
        photoCount: photos.length,
        voiceBackup: voiceEnabled,
      });
      if (res.ok) setJustSaved(true);
    } finally {
      setSavingFace(false);
    }
  };

  const handleJoinSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setJoining(true);
    setJoinFeedback(null);
    try {
      const res = await joinClassByCode(joinCodeInput);
      if (!res.ok) {
        setJoinFeedback({
          kind: res.info ? "info" : "error",
          text: res.info ?? res.error ?? "Unable to join class.",
        });
        return;
      }
      setJoinCodeInput("");
      setJoinOpen(false);
    } finally {
      setJoining(false);
    }
  };

  return (
    <div className="min-h-screen bg-canvas">
      <PortalHeader role="student" />

      <main className="mx-auto max-w-5xl space-y-7 px-4 py-8 sm:px-6 sm:py-12">
        {loadingAuth ? (
          <div className="flex items-center justify-center gap-2 py-20 text-sm text-stone">
            <Loader2 className="h-4 w-4 animate-spin text-burgundy" />
            Loading your student ledger…
          </div>
        ) : (
          <>
            {/* Student header */}
            <section>
              <p className="font-mono text-xs font-semibold uppercase tracking-[0.16em] text-burgundy">
                {profile?.roll_no ?? "STUDENT"} · Student Ledger (Read-Only)
              </p>
              <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-ink sm:text-[42px] sm:leading-[1.08]">
                {profile?.name ?? "Student"}
              </h1>
              <p className="mt-1.5 text-sm text-stone">
                Keep your enrollment photos current and track your 75% exam
                eligibility across every subject.
              </p>
            </section>

            {/* Face Enrollment Card */}
            <section className="editorial-card rounded-3xl p-6 sm:p-7">
              <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                <div>
                  <div className="inline-flex items-center gap-1.5 rounded-full border border-[#E3C6CA] bg-[#FBF0F1] px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.1em] text-burgundy">
                    <Camera className="h-3 w-3" />
                    Face Enrollment
                  </div>
                  <h2 className="mt-2 font-display text-2xl font-medium text-ink">
                    Classroom recognition profile
                  </h2>
                  <p className="mt-1 text-sm text-stone">
                    Upload 1–3 well-lit portrait photos for accurate AI
                    attendance matching.
                    {profile?.face_enrolled_at
                      ? ` Last saved ${new Date(
                          profile.face_enrolled_at
                        ).toLocaleDateString()}.`
                      : ""}
                  </p>
                </div>

                {photos.length < 3 ? (
                  <button
                    type="button"
                    onClick={handleLoadSampleEnrollment}
                    className="inline-flex min-h-[40px] shrink-0 items-center justify-center gap-1.5 rounded-full border border-border-warm bg-canvas px-4 text-xs font-semibold text-burgundy transition hover:bg-[#F7EFF0]"
                  >
                    <Sparkles className="h-3.5 w-3.5" />
                    Add Sample Photos
                  </button>
                ) : null}
              </div>

              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                capture="user"
                multiple
                className="hidden"
                onChange={(e) => handlePhotoUpload(e.target.files)}
              />

              <div className="mt-6 grid grid-cols-3 gap-3 sm:max-w-lg sm:gap-4">
                {[0, 1, 2].map((slot) => {
                  const photo = photos[slot];
                  const labels = ["Front", "Left 15°", "Right 15°"];
                  return photo ? (
                    <div
                      key={slot}
                      className="group relative aspect-square overflow-hidden rounded-2xl border border-border-warm bg-canvas"
                    >
                      <img
                        src={photo}
                        alt={`Enrollment photo ${slot + 1}`}
                        className="h-full w-full object-cover"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          setPhotos((prev) =>
                            prev.filter((_, idx) => idx !== slot)
                          );
                          setJustSaved(false);
                        }}
                        aria-label={`Remove ${labels[slot]} photo`}
                        className="absolute right-2 top-2 grid h-7 w-7 place-items-center rounded-full bg-[#18181B]/72 text-white transition hover:bg-[#882531]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ) : (
                    <button
                      key={slot}
                      type="button"
                      onClick={() => fileInputRef.current?.click()}
                      className="flex aspect-square flex-col items-center justify-center gap-1.5 rounded-2xl border-2 border-dashed border-[#D8D0C3] bg-canvas text-stone transition hover:border-burgundy hover:text-burgundy"
                    >
                      <Plus className="h-5 w-5" />
                      <span className="text-[11px] font-medium">
                        {labels[slot]}
                      </span>
                    </button>
                  );
                })}
              </div>

              <div className="mt-6 flex flex-col gap-4 border-t border-border-warm pt-5 sm:flex-row sm:items-center sm:justify-between">
                <button
                  type="button"
                  role="switch"
                  aria-checked={voiceEnabled}
                  onClick={() => {
                    setVoiceEnabled((v) => !v);
                    setJustSaved(false);
                  }}
                  className="flex items-center gap-3 text-left"
                >
                  <span
                    className={`relative inline-flex h-6 w-11 shrink-0 items-center rounded-full transition ${
                      voiceEnabled ? "bg-burgundy" : "bg-[#D9D3C7]"
                    }`}
                  >
                    <span
                      className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-sm transition ${
                        voiceEnabled ? "translate-x-6" : "translate-x-1"
                      }`}
                    />
                  </span>
                  <span className="flex items-center gap-2 text-sm text-ink">
                    <Mic className="h-4 w-4 text-stone" />
                    <span>
                      Optional voice sample backup
                      <span className="block text-xs text-stone">
                        Used only if classroom lighting obscures your face
                      </span>
                    </span>
                  </span>
                </button>

                <button
                  type="button"
                  disabled={photos.length === 0 || savingFace}
                  onClick={handleSaveEnrollment}
                  className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-full bg-burgundy px-6 text-sm font-semibold text-[#FAF8F5] shadow-sm transition hover:brightness-110 disabled:opacity-45"
                >
                  {savingFace ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : justSaved || profile?.face_enrolled_at ? (
                    <>
                      <CheckCircle2 className="h-4 w-4" />
                      Enrollment Saved
                    </>
                  ) : (
                    "Save Enrollment"
                  )}
                </button>
              </div>
            </section>

            {/* Overall Attendance Hero Card */}
            <section
              className={`editorial-card rounded-3xl p-6 sm:p-8 ${
                !hasSessions
                  ? "bg-white"
                  : isEligible
                  ? "border-[#C9DFD2] bg-gradient-to-br from-white via-white to-[#F3F8F5]"
                  : "border-[#E8C5CA] bg-gradient-to-br from-white via-white to-[#FCF4F5]"
              }`}
            >
              <div className="flex flex-col gap-5 sm:flex-row sm:items-end sm:justify-between">
                <div>
                  <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-stone">
                    Overall Attendance Standing
                  </p>
                  <div className="mt-2 flex flex-wrap items-baseline gap-4">
                    <span className="font-mono text-5xl font-semibold tracking-tight tabular-nums text-ink sm:text-6xl">
                      {hasSessions ? formatPct(overall.percentage) : "—"}
                    </span>
                    <EligibilityPill
                      percentage={overall.percentage}
                      total={overall.total}
                    />
                  </div>
                  <p className="mt-2 font-mono text-xs text-stone">
                    {hasSessions
                      ? `${overall.attended} attended out of ${overall.total} total classes`
                      : "No attendance sessions recorded yet"}
                  </p>
                </div>

                <div className="flex items-start gap-2.5 rounded-2xl border border-border-warm bg-white/80 px-4 py-3 text-xs leading-relaxed text-ink sm:max-w-xs">
                  {!hasSessions ? (
                    <>
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-stone" />
                      <span>
                        Join your classes below using your teacher&apos;s
                        6-character code. Your standing updates after each saved
                        session.
                      </span>
                    </>
                  ) : isEligible ? (
                    <>
                      <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1E5238]" />
                      <span>
                        You meet the university&apos;s 75% exam eligibility
                        requirement. Keep tracking subjects with smaller margins.
                      </span>
                    </>
                  ) : (
                    <>
                      <TriangleAlert className="mt-0.5 h-4 w-4 shrink-0 text-[#882531]" />
                      <span>
                        Shortage alert: attend the next{" "}
                        <strong className="font-mono">{neededFor75}</strong>{" "}
                        consecutive classes to reach 75%.
                      </span>
                    </>
                  )}
                </div>
              </div>

              <div className="mt-6">
                <div className="relative h-3 w-full rounded-full bg-[#ECE8DF]">
                  <div
                    className={`h-full rounded-full transition-all duration-500 ${
                      isEligible ? "bg-[#1E5238]" : "bg-[#882531]"
                    }`}
                    style={{
                      width: hasSessions
                        ? `${Math.min(100, overall.percentage)}%`
                        : "0%",
                    }}
                  />
                  <span
                    className="absolute -top-1.5 bottom-[-6px] w-[2px] rounded-full bg-ink"
                    style={{ left: "75%" }}
                    title="75% Eligibility threshold"
                  />
                </div>
                <div className="relative mt-2 h-4 font-mono text-[10px] text-stone">
                  <span className="absolute left-0">0%</span>
                  <span
                    className="absolute -translate-x-1/2 font-semibold text-ink"
                    style={{ left: "75%" }}
                  >
                    75% Min
                  </span>
                  <span className="absolute right-0">100%</span>
                </div>
              </div>
            </section>

            {/* Subject-wise attendance cards */}
            <section>
              <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h2 className="font-display text-2xl font-medium text-ink">
                    Subject Breakdown
                  </h2>
                  <span className="font-mono text-xs text-stone">
                    {subjectCards.length} enrolled course
                    {subjectCards.length === 1 ? "" : "s"}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setJoinFeedback(null);
                    setJoinOpen(true);
                  }}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-burgundy px-5 text-xs font-semibold text-[#FAF8F5] shadow-sm transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 sm:text-sm"
                >
                  <Plus className="h-4 w-4" />
                  Join Class
                </button>
              </div>

              {loadingData ? (
                <div className="flex items-center justify-center gap-2 py-12 text-sm text-stone">
                  <Loader2 className="h-4 w-4 animate-spin text-burgundy" />
                  Refreshing enrolled classes…
                </div>
              ) : subjectCards.length === 0 ? (
                <div className="editorial-card rounded-2xl px-6 py-12 text-center">
                  <p className="font-display text-xl font-medium text-ink">
                    No classes joined yet
                  </p>
                  <p className="mx-auto mt-1.5 max-w-sm text-sm text-stone">
                    Tap <strong>Join Class</strong> and enter the 6-character
                    Join Code shared by your teacher.
                  </p>
                </div>
              ) : (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  {subjectCards.map(({ subject, stats }) => {
                    const subHasSessions = stats.total > 0;
                    const ok = !subHasSessions || stats.percentage >= 75;
                    return (
                      <article
                        key={subject.id}
                        className={`editorial-card rounded-2xl p-5 sm:p-6 ${
                          subHasSessions && !ok ? "border-[#E8C5CA]" : ""
                        }`}
                      >
                        <div className="flex items-start justify-between gap-3">
                          <div>
                            <span className="font-mono text-xs font-semibold tracking-[0.06em] text-burgundy">
                              {subject.code}
                            </span>
                            <span className="mx-2 text-[#C8C0B2]">·</span>
                            <span className="text-xs text-stone">
                              {subject.class_type === "lab" ? "Lab" : "Lecture"}
                            </span>
                            <h3 className="mt-1 font-display text-2xl font-medium text-ink">
                              {subject.name}
                            </h3>
                          </div>
                          <span
                            className={`font-mono text-xl font-semibold tabular-nums ${
                              !subHasSessions
                                ? "text-stone"
                                : ok
                                ? "text-ink"
                                : "text-[#882531]"
                            }`}
                          >
                            {subHasSessions ? formatPct(stats.percentage) : "—"}
                          </span>
                        </div>

                        <div className="relative mt-5 h-2.5 w-full rounded-full bg-[#ECE8DF]">
                          <div
                            className={`h-full rounded-full transition-all duration-500 ${
                              ok ? "bg-burgundy" : "bg-[#882531]"
                            }`}
                            style={{
                              width: subHasSessions
                                ? `${Math.min(100, stats.percentage)}%`
                                : "0%",
                            }}
                          />
                          <span
                            className="absolute -top-1 bottom-[-4px] w-[2px] rounded-full bg-ink/80"
                            style={{ left: "75%" }}
                            title="75% Eligibility threshold"
                          />
                        </div>

                        <div className="mt-4 flex flex-wrap items-center justify-between gap-2 text-xs">
                          <span className="font-mono text-stone">
                            {subHasSessions
                              ? `${stats.attended} / ${stats.total} attended`
                              : "Newly joined · 0 sessions yet"}
                          </span>

                          <div className="flex flex-wrap items-center gap-1.5">
                            {stats.medical > 0 ? (
                              <span className="rounded-full border border-[#EFD9AF] bg-[#FDF5E7] px-2 py-0.5 text-[10px] font-semibold text-[#8A5A12]">
                                {stats.medical} Medical credited
                              </span>
                            ) : null}
                            {stats.fest > 0 ? (
                              <span className="rounded-full border border-[#CDD3EC] bg-[#EEF0FA] px-2 py-0.5 text-[10px] font-semibold text-[#37417D]">
                                {stats.fest} Fest credited
                              </span>
                            ) : null}
                            {subHasSessions && !ok ? (
                              <span className="rounded-full border border-[#E8C5CA] bg-[#FBF0F1] px-2 py-0.5 text-[10px] font-semibold text-[#882531]">
                                Shortage
                              </span>
                            ) : null}
                            {!subHasSessions ? (
                              <span className="rounded-full border border-[#DDD7CB] bg-[#F4F1EA] px-2 py-0.5 text-[10px] font-semibold text-stone">
                                Enrolled
                              </span>
                            ) : null}
                          </div>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </section>
          </>
        )}
      </main>

      {/* Join Class Modal */}
      {joinOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="join-class-title"
        >
          <div
            className="absolute inset-0 bg-[#181410]/45 backdrop-blur-[3px]"
            onClick={() => setJoinOpen(false)}
          />
          <div className="animate-modal-rise relative w-full max-w-md rounded-2xl border border-border-warm bg-surface p-6 shadow-2xl sm:p-7">
            <button
              type="button"
              onClick={() => setJoinOpen(false)}
              aria-label="Close join class modal"
              className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-stone transition hover:bg-canvas hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-burgundy">
              Classroom Enrollment
            </p>
            <h2
              id="join-class-title"
              className="mt-1 font-display text-2xl font-medium text-ink"
            >
              Join a class
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-stone">
              Enter the 6-character Join Code shared by your teacher. Joining
              syncs directly to their live Supabase roster.
            </p>

            <form onSubmit={handleJoinSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="join-code-input"
                  className="mb-1.5 block text-xs font-medium text-stone"
                >
                  6-Character Class Join Code
                </label>
                <input
                  id="join-code-input"
                  type="text"
                  maxLength={6}
                  autoFocus
                  value={joinCodeInput}
                  onChange={(e) => {
                    setJoinCodeInput(e.target.value.toUpperCase());
                    setJoinFeedback(null);
                  }}
                  placeholder="CS301A"
                  className="min-h-[52px] w-full rounded-xl border border-border-warm bg-canvas px-4 text-center font-mono text-xl font-semibold uppercase tracking-[0.28em] text-ink outline-none transition placeholder:text-[#B5AEA1] focus:border-burgundy focus:ring-2 focus:ring-burgundy/15"
                />
              </div>

              {joinFeedback ? (
                <p
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    joinFeedback.kind === "error"
                      ? "border-[#E8C5CA] bg-[#FBF0F1] text-[#882531]"
                      : "border-[#CBD8E6] bg-[#EDF2F7] text-navy"
                  }`}
                >
                  {joinFeedback.text}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setJoinOpen(false)}
                  className="min-h-[44px] rounded-full border border-border-warm px-5 text-sm font-medium text-stone transition hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={joining}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-burgundy px-5 text-sm font-semibold text-[#FAF8F5] transition hover:brightness-110 disabled:opacity-60"
                >
                  {joining ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Join Class"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  Camera,
  FileSpreadsheet,
  Loader2,
  Plus,
  Users,
  X,
} from "lucide-react";
import { PortalHeader } from "@/components/PortalHeader";
import { JoinCodeBadge } from "@/components/JoinCodeBadge";
import { useLedger } from "@/context/LedgerContext";
import { ClassType, computeSubjectSummary, formatPct } from "@/lib/types";

export default function TeacherHomePage() {
  const { profile, subjects, loadingAuth, loadingData, addSubject } =
    useLedger();
  const [modalOpen, setModalOpen] = useState(false);
  const [code, setCode] = useState("");
  const [name, setName] = useState("");
  const [classType, setClassType] = useState<ClassType>("lecture");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !name.trim()) return;
    setError(null);
    setSaving(true);
    try {
      const res = await addSubject({ code, name, classType });
      if (!res.ok) {
        setError(res.error ?? "Unable to create subject.");
        return;
      }
      setCode("");
      setName("");
      setClassType("lecture");
      setModalOpen(false);
    } finally {
      setSaving(false);
    }
  };

  const displayName = profile?.name ?? "Professor";

  return (
    <div className="min-h-screen bg-canvas">
      <PortalHeader role="teacher" />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-9">
        {/* Editorial greeting header */}
        <section className="flex flex-col gap-4 border-b border-border-warm pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-navy">
              Faculty Desk · Supabase Live
            </p>
            <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-[42px] sm:leading-[1.08]">
              Good day, {displayName}
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone sm:text-[15px]">
              Select a subject to capture classroom attendance or review
              eligibility reports, join codes, and override records.
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setError(null);
              setModalOpen(true);
            }}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-[#FAF8F5] shadow-sm transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0"
          >
            <Plus className="h-4 w-4" />
            Add Subject
          </button>
        </section>

        {/* Loading state */}
        {loadingAuth || loadingData ? (
          <div className="flex items-center justify-center gap-2.5 py-20 text-sm text-stone">
            <Loader2 className="h-4 w-4 animate-spin text-navy" />
            Loading your subjects…
          </div>
        ) : subjects.length === 0 ? (
          /* Clean empty state for newly registered teachers */
          <section className="editorial-card mt-8 rounded-3xl px-6 py-14 text-center">
            <p className="font-display text-2xl font-medium text-ink">
              No subjects yet
            </p>
            <p className="mx-auto mt-2 max-w-md text-sm text-stone">
              Create your first lecture or lab volume to generate a 6-character
              Join Code and begin recording attendance.
            </p>
            <button
              type="button"
              onClick={() => {
                setError(null);
                setModalOpen(true);
              }}
              className="mt-6 inline-flex min-h-[46px] items-center gap-2 rounded-full bg-navy px-6 text-sm font-semibold text-[#FAF8F5] transition hover:brightness-110"
            >
              <Plus className="h-4 w-4" />
              Add First Subject
            </button>
          </section>
        ) : (
          /* Responsive subject card grid */
          <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {subjects.map((subject) => {
              const summary = computeSubjectSummary(subject);
              const hasRisk = summary.below75Count > 0;
              const isLab = subject.class_type === "lab";

              return (
                <article
                  key={subject.id}
                  className="editorial-card editorial-card-hover flex flex-col justify-between rounded-2xl p-5"
                >
                  <div>
                    <div className="flex items-start justify-between gap-3">
                      <span className="font-mono text-xs font-semibold tracking-[0.08em] text-navy">
                        {subject.code}
                      </span>
                      <span
                        className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.08em] ${
                          isLab
                            ? "border-[#CDD3EC] bg-[#EEF0FA] text-[#37417D]"
                            : "border-[#E3DDD0] bg-[#F5F2EC] text-stone"
                        }`}
                      >
                        {isLab ? "Lab" : "Lecture"}
                      </span>
                    </div>

                    <h2 className="mt-3 font-display text-[25px] font-medium leading-[1.18] tracking-tight text-ink">
                      {subject.name}
                    </h2>

                    <div className="mt-4">
                      <JoinCodeBadge code={subject.join_code} compact />
                    </div>

                    <div className="mt-4 grid grid-cols-3 gap-3 border-y border-border-warm py-4">
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-stone">
                          Enrolled
                        </p>
                        <p className="mt-1 flex items-center gap-1 font-mono text-base font-medium tabular-nums text-ink">
                          <Users className="h-3.5 w-3.5 text-[#8E897E]" />
                          {subject.enrolledStudents.length}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-stone">
                          Avg %
                        </p>
                        <p className="mt-1 font-mono text-base font-medium tabular-nums text-ink">
                          {summary.totalSessions > 0
                            ? formatPct(summary.avgPercentage)
                            : "—"}
                        </p>
                      </div>
                      <div>
                        <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-stone">
                          &lt; 75%
                        </p>
                        <p
                          className={`mt-1 flex items-center gap-1 font-mono text-base font-medium tabular-nums ${
                            hasRisk ? "text-[#882531]" : "text-[#1E5238]"
                          }`}
                        >
                          {hasRisk ? <AlertCircle className="h-3.5 w-3.5" /> : null}
                          {summary.below75Count}
                        </p>
                      </div>
                    </div>
                  </div>

                  <div className="mt-5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
                    <Link
                      href={`/teacher/subjects/${subject.id}/attendance`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl bg-navy px-3.5 text-xs font-semibold text-[#FAF8F5] transition hover:brightness-110"
                    >
                      <Camera className="h-3.5 w-3.5" />
                      Take Attendance
                    </Link>
                    <Link
                      href={`/teacher/subjects/${subject.id}/report`}
                      className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-border-warm bg-canvas px-3.5 text-xs font-semibold text-ink transition hover:border-[#CFC6B6] hover:bg-[#F2EDE4]"
                    >
                      <FileSpreadsheet className="h-3.5 w-3.5" />
                      View Report
                    </Link>
                  </div>
                </article>
              );
            })}
          </section>
        )}
      </main>

      {/* Add Subject Modal */}
      {modalOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-subject-title"
        >
          <div
            className="absolute inset-0 bg-[#181410]/40 backdrop-blur-[3px]"
            onClick={() => setModalOpen(false)}
          />
          <div className="animate-modal-rise relative w-full max-w-md rounded-2xl border border-border-warm bg-surface p-6 shadow-2xl sm:p-7">
            <button
              type="button"
              onClick={() => setModalOpen(false)}
              aria-label="Close modal"
              className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-stone transition hover:bg-canvas hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-navy">
              New Ledger Volume
            </p>
            <h2
              id="add-subject-title"
              className="mt-1 font-display text-2xl font-medium text-ink"
            >
              Add a subject
            </h2>

            <form onSubmit={handleAdd} className="mt-5 space-y-4">
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sub-code"
                    className="mb-1.5 block text-xs font-medium text-stone"
                  >
                    Subject Code
                  </label>
                  <input
                    id="sub-code"
                    type="text"
                    required
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="CS301"
                    className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 font-mono text-sm uppercase text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                  />
                </div>
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-stone">
                    Format
                  </span>
                  <div className="grid grid-cols-2 rounded-xl border border-border-warm bg-canvas p-1">
                    {(["lecture", "lab"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setClassType(opt)}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold transition ${
                          classType === opt
                            ? "bg-navy text-[#FAF8F5]"
                            : "text-stone hover:text-ink"
                        }`}
                      >
                        {opt === "lecture" ? "Lecture" : "Lab"}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div>
                <label
                  htmlFor="sub-title"
                  className="mb-1.5 block text-xs font-medium text-stone"
                >
                  Subject Name
                </label>
                <input
                  id="sub-title"
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Operating Systems"
                  className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 text-sm text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                />
              </div>

              <p className="rounded-xl border border-border-warm bg-canvas px-3.5 py-2.5 text-xs text-stone">
                A unique 6-character Join Code will be generated automatically so
                students can enroll from their dashboard.
              </p>

              {error ? (
                <p className="rounded-xl border border-[#E8C5CA] bg-[#FBF0F1] px-3.5 py-2.5 text-xs font-medium text-[#882531]">
                  {error}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2.5 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="min-h-[44px] rounded-full border border-border-warm px-5 text-sm font-medium text-stone transition hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-[#FAF8F5] transition hover:brightness-110 disabled:opacity-60"
                >
                  {saving ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Create Subject"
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

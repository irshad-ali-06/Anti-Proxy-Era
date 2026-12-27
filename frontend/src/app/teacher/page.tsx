"use client";

import { useState } from "react";
import Link from "next/link";
import {
  AlertCircle,
  BookMarked,
  CalendarDays,
  Camera,
  FileSpreadsheet,
  Plus,
  Users,
  X,
} from "lucide-react";
import { PortalHeader } from "@/components/PortalHeader";
import { JoinCodeBadge } from "@/components/JoinCodeBadge";
import { useLedger } from "@/context/LedgerContext";
import { computeSubjectSummary, formatPct, SubjectType } from "@/data/demo";

export default function TeacherHomePage() {
  const { subjects, addSubject } = useLedger();
  const [modalOpen, setModalOpen] = useState(false);
  const [code, setCode] = useState("");
  const [title, setTitle] = useState("");
  const [type, setType] = useState<SubjectType>("Lecture");
  const [semester, setSemester] = useState("Sem V · Section A");
  const [schedule, setSchedule] = useState("Tue · Thu · 10:00");

  const handleAdd = (e: React.FormEvent) => {
    e.preventDefault();
    if (!code.trim() || !title.trim()) return;
    addSubject({ code, title, type, semester, schedule });
    setCode("");
    setTitle("");
    setType("Lecture");
    setSemester("Sem V · Section A");
    setSchedule("Tue · Thu · 10:00");
    setModalOpen(false);
  };

  return (
    <div className="min-h-screen bg-canvas">
      <PortalHeader role="teacher" />

      <main className="mx-auto max-w-6xl px-4 py-6 sm:px-6 sm:py-9">
        {/* Editorial greeting header */}
        <section className="flex flex-col gap-4 border-b border-border-warm pb-6 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-navy">
              Faculty Desk · Autumn Term 2026
            </p>
            <h1 className="mt-2 font-display text-3xl font-medium tracking-tight text-ink sm:text-[42px] sm:leading-[1.08]">
              Good afternoon, Prof. Rao
            </h1>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-stone sm:text-[15px]">
              Select a subject to capture classroom attendance with AI face recognition
              or review eligibility reports and override records.
            </p>
          </div>

          <button
            type="button"
            onClick={() => setModalOpen(true)}
            className="inline-flex min-h-[46px] shrink-0 items-center justify-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-[#FAF8F5] shadow-sm transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0"
          >
            <Plus className="h-4 w-4" />
            Add Subject
          </button>
        </section>

        {/* Responsive subject card grid */}
        <section className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {subjects.map((subject) => {
            const summary = computeSubjectSummary(subject);
            const hasRisk = summary.below75Count > 0;
            const isLab = subject.type === "Lab";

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
                      {subject.type}
                    </span>
                  </div>

                  <h2 className="mt-3 font-display text-[25px] font-medium leading-[1.18] tracking-tight text-ink">
                    {subject.title}
                  </h2>

                  <div className="mt-2.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-stone">
                    <span className="inline-flex items-center gap-1">
                      <BookMarked className="h-3.5 w-3.5 text-[#8E897E]" />
                      {subject.semester}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <CalendarDays className="h-3.5 w-3.5 text-[#8E897E]" />
                      {subject.schedule}
                    </span>
                  </div>

                  {/* Join Code Badge */}
                  <div className="mt-4">
                    <JoinCodeBadge code={subject.joinCode} compact />
                  </div>

                  {/* Clean horizontal rule & KPI stats */}
                  <div className="mt-4 grid grid-cols-3 gap-3 border-y border-border-warm py-4">
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-stone">
                        Enrolled
                      </p>
                      <p className="mt-1 flex items-center gap-1 font-mono text-base font-medium tabular-nums text-ink">
                        <Users className="h-3.5 w-3.5 text-[#8E897E]" />
                        {subject.enrolledStudentIds.length}
                      </p>
                    </div>
                    <div>
                      <p className="text-[11px] font-medium uppercase tracking-[0.08em] text-stone">
                        Avg %
                      </p>
                      <p className="mt-1 font-mono text-base font-medium tabular-nums text-ink">
                        {formatPct(summary.avgPercentage)}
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

                {/* Action buttons */}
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
                    placeholder="CS308"
                    className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 font-mono text-sm uppercase text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                  />
                </div>
                <div>
                  <span className="mb-1.5 block text-xs font-medium text-stone">
                    Format
                  </span>
                  <div className="grid grid-cols-2 rounded-xl border border-border-warm bg-canvas p-1">
                    {(["Lecture", "Lab"] as const).map((opt) => (
                      <button
                        key={opt}
                        type="button"
                        onClick={() => setType(opt)}
                        className={`min-h-[34px] rounded-lg text-xs font-semibold transition ${
                          type === opt
                            ? "bg-navy text-[#FAF8F5]"
                            : "text-stone hover:text-ink"
                        }`}
                      >
                        {opt}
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
                  Subject Title
                </label>
                <input
                  id="sub-title"
                  type="text"
                  required
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="Distributed Systems"
                  className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 text-sm text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="sub-sem"
                    className="mb-1.5 block text-xs font-medium text-stone"
                  >
                    Semester & Section
                  </label>
                  <input
                    id="sub-sem"
                    type="text"
                    value={semester}
                    onChange={(e) => setSemester(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 text-sm text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                  />
                </div>
                <div>
                  <label
                    htmlFor="sub-schedule"
                    className="mb-1.5 block text-xs font-medium text-stone"
                  >
                    Schedule
                  </label>
                  <input
                    id="sub-schedule"
                    type="text"
                    value={schedule}
                    onChange={(e) => setSchedule(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 text-sm text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                  />
                </div>
              </div>

              <p className="rounded-xl border border-border-warm bg-canvas px-3.5 py-2.5 text-xs text-stone">
                A unique 6-character Join Code will be generated automatically so
                students can enroll from their dashboard.
              </p>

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
                  className="min-h-[44px] rounded-full bg-navy px-5 text-sm font-semibold text-[#FAF8F5] transition hover:brightness-110"
                >
                  Create Subject
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}
    </div>
  );
}

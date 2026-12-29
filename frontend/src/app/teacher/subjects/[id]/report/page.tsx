"use client";

import { use, useMemo, useState } from "react";
import * as XLSX from "xlsx";
import {
  AlertTriangle,
  Download,
  Loader2,
  MessageCircle,
  Search,
  SlidersHorizontal,
  UserPlus,
  X,
} from "lucide-react";
import { PortalHeader } from "@/components/PortalHeader";
import { JoinCodeBadge } from "@/components/JoinCodeBadge";
import { EligibilityPill, StatusPill } from "@/components/StatusPill";
import { WhatsAppShareModal } from "@/components/WhatsAppShareModal";
import { useLedger } from "@/context/LedgerContext";
import {
  AttendanceStatus,
  computeStudentOverallStats,
  computeStudentSubjectStats,
  computeSubjectSummary,
  formatPct,
} from "@/lib/types";

const ADJUST_OPTIONS: Array<{ status: AttendanceStatus; label: string }> = [
  { status: "absent", label: "Absent" },
  { status: "manual_present", label: "Manual" },
  { status: "medical", label: "Medical" },
  { status: "fest", label: "Fest" },
];

export default function SubjectReportPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = use(params);
  const {
    subjects,
    loadingAuth,
    loadingData,
    addStudentToSubject,
    updateAttendanceStatus,
    showToast,
  } = useLedger();
  const subject = subjects.find((s) => s.id === id);

  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<"all" | "below75">("all");
  const [adjustStudentId, setAdjustStudentId] = useState<string | null>(null);
  const [updatingKey, setUpdatingKey] = useState<string | null>(null);
  const [shareOpen, setShareOpen] = useState(false);

  const [addOpen, setAddOpen] = useState(false);
  const [stuName, setStuName] = useState("");
  const [stuRoll, setStuRoll] = useState("");
  const [stuEmail, setStuEmail] = useState("");
  const [addingStu, setAddingStu] = useState(false);
  const [addFeedback, setAddFeedback] = useState<{
    kind: "error" | "info";
    text: string;
  } | null>(null);

  const roster = subject?.enrolledStudents ?? [];
  const summary = useMemo(
    () =>
      subject
        ? computeSubjectSummary(subject)
        : { avgPercentage: 100, below75Count: 0, totalSessions: 0 },
    [subject]
  );

  const rows = useMemo(() => {
    if (!subject) return [];
    const q = query.trim().toLowerCase();
    return roster
      .map((student) => {
        const subj = computeStudentSubjectStats(subject, student.id);
        const overall = computeStudentOverallStats(subjects, student.id);
        return { student, subj, overall };
      })
      .filter(({ student, subj }) => {
        if (filter === "below75" && (subj.total === 0 || subj.percentage >= 75)) {
          return false;
        }
        if (!q) return true;
        return (
          student.name.toLowerCase().includes(q) ||
          (student.roll_no ?? "").toLowerCase().includes(q) ||
          student.email.toLowerCase().includes(q)
        );
      });
  }, [roster, subject, subjects, query, filter]);

  const activeAdjust = useMemo(() => {
    if (!subject || !adjustStudentId) return null;
    const student = roster.find((s) => s.id === adjustStudentId);
    if (!student) return null;
    return {
      student,
      subj: computeStudentSubjectStats(subject, student.id),
      overall: computeStudentOverallStats(subjects, student.id),
    };
  }, [adjustStudentId, roster, subject, subjects]);

  const handleAddStudentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!subject) return;
    setAddingStu(true);
    setAddFeedback(null);
    try {
      const res = await addStudentToSubject(subject.id, {
        name: stuName,
        rollNo: stuRoll,
        email: stuEmail,
      });
      if (!res.ok) {
        setAddFeedback({
          kind: res.info ? "info" : "error",
          text: res.info ?? res.error ?? "Unable to add student.",
        });
        return;
      }
      setStuName("");
      setStuRoll("");
      setStuEmail("");
      setAddOpen(false);
    } finally {
      setAddingStu(false);
    }
  };

  const handleStatusChange = async (
    sessionId: string,
    studentId: string,
    status: AttendanceStatus
  ) => {
    setUpdatingKey(`${sessionId}:${studentId}`);
    try {
      const res = await updateAttendanceStatus({
        sessionId,
        studentId,
        status,
        overrideNote:
          status === "absent"
            ? null
            : `Updated to ${status.replace("_", " ")} from Report`,
      });
      if (!res.ok) {
        showToast(res.error ?? "Could not update status.");
      }
    } finally {
      setUpdatingKey(null);
    }
  };

  const handleDownloadExcel = () => {
    if (!subject) return;
    const sheetData = roster.map((student) => {
      const subj = computeStudentSubjectStats(subject, student.id);
      const overall = computeStudentOverallStats(subjects, student.id);
      return {
        "Roll No": student.roll_no ?? "—",
        "Student Name": student.name,
        Email: student.email,
        Attended: subj.attended,
        "Total Sessions": subj.total,
        "Subject %": subj.total > 0 ? Number(subj.percentage.toFixed(1)) : "—",
        "Overall %":
          overall.total > 0 ? Number(overall.percentage.toFixed(1)) : "—",
        Eligibility:
          subj.total === 0
            ? "Enrolled"
            : subj.percentage >= 75
            ? "Eligible"
            : "Below 75%",
        Medical: subj.medical,
        "Fest / On-Duty": subj.fest,
        Manual: subj.manual,
      };
    });
    const ws = XLSX.utils.json_to_sheet(sheetData);
    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, subject.code);
    XLSX.writeFile(wb, `${subject.code}-Attendance-Report.xlsx`);
    showToast(`Exported ${subject.code}-Attendance-Report.xlsx`);
  };

  const whatsappMessage = useMemo(() => {
    if (!subject) return "";
    const shortage = roster
      .map((s) => ({
        s,
        st: computeStudentSubjectStats(subject, s.id),
      }))
      .filter((x) => x.st.total > 0 && x.st.percentage < 75);

    const lines = [
      `*Attendance Digest — ${subject.code} ${subject.name}*`,
      `Join Code: ${subject.join_code}`,
      `Sessions held: ${summary.totalSessions}`,
      `Class average: ${summary.totalSessions > 0 ? formatPct(summary.avgPercentage) : "—"}`,
      `Students below 75%: ${shortage.length}`,
      "",
      ...(shortage.length > 0
        ? [
            "Attention required:",
            ...shortage.map(
              (x) =>
                `• ${x.s.roll_no ?? "—"} ${x.s.name} — ${formatPct(x.st.percentage)} (${x.st.attended}/${x.st.total})`
            ),
          ]
        : ["All enrolled students are currently above 75%."]),
    ];
    return lines.join("\n");
  }, [roster, subject, summary]);

  if (loadingAuth || loadingData) {
    return (
      <div className="min-h-screen bg-canvas">
        <PortalHeader role="teacher" backHref="/teacher" backLabel="All Subjects" />
        <div className="flex items-center justify-center gap-2 py-24 text-sm text-stone">
          <Loader2 className="h-4 w-4 animate-spin text-navy" />
          Loading report…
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
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-canvas">
      <PortalHeader role="teacher" backHref="/teacher" backLabel="All Subjects" />

      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6 sm:py-10">
        {/* Header & export actions */}
        <section className="flex flex-col gap-5 border-b border-border-warm pb-7 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="font-mono text-xs font-semibold tracking-[0.1em] text-navy">
              {subject.code} · {subject.class_type.toUpperCase()} REPORT
            </p>
            <h1 className="mt-1.5 font-display text-3xl font-medium tracking-tight text-ink sm:text-[40px]">
              {subject.name}
            </h1>
            <div className="mt-3">
              <JoinCodeBadge code={subject.join_code} />
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              onClick={() => {
                setAddFeedback(null);
                setAddOpen(true);
              }}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-navy px-4 text-xs font-semibold text-[#FAF8F5] transition hover:brightness-110 sm:text-sm"
            >
              <UserPlus className="h-4 w-4" />
              Add Student
            </button>
            <button
              type="button"
              onClick={handleDownloadExcel}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full border border-border-warm bg-surface px-4 text-xs font-semibold text-ink transition hover:border-[#CFC6B6] hover:bg-[#F3EFE7] sm:text-sm"
            >
              <Download className="h-4 w-4" />
              Download Excel
            </button>
            <button
              type="button"
              onClick={() => setShareOpen(true)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-[#1E5238] px-4 text-xs font-semibold text-[#FAF8F5] transition hover:brightness-110 sm:text-sm"
            >
              <MessageCircle className="h-4 w-4" />
              Share WhatsApp
            </button>
          </div>
        </section>

        {/* KPI Strip */}
        <section className="mt-7 grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="editorial-card rounded-2xl p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone">
              Total Sessions
            </p>
            <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-ink">
              {summary.totalSessions}
            </p>
          </div>
          <div className="editorial-card rounded-2xl p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone">
              Avg Attendance %
            </p>
            <p className="mt-2 font-mono text-3xl font-medium tabular-nums text-ink">
              {summary.totalSessions > 0 ? formatPct(summary.avgPercentage) : "—"}
            </p>
          </div>
          <div className="editorial-card rounded-2xl p-5">
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-stone">
              Below 75% Count
            </p>
            <p
              className={`mt-2 flex items-center gap-2 font-mono text-3xl font-medium tabular-nums ${
                summary.below75Count > 0 ? "text-[#882531]" : "text-[#1E5238]"
              }`}
            >
              {summary.below75Count}
              {summary.below75Count > 0 ? (
                <AlertTriangle className="h-5 w-5" />
              ) : null}
            </p>
          </div>
        </section>

        {/* Search & filter controls */}
        <section className="mt-7 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="relative w-full sm:max-w-sm">
            <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-stone" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search roll no or student name…"
              className="min-h-[44px] w-full rounded-full border border-border-warm bg-surface pl-10 pr-4 text-sm text-ink outline-none transition placeholder:text-[#9D978C] focus:border-navy focus:ring-2 focus:ring-navy/10"
            />
          </div>

          <div className="inline-flex rounded-full border border-border-warm bg-[#EFECE5] p-1">
            <button
              type="button"
              onClick={() => setFilter("all")}
              className={`min-h-[38px] rounded-full px-4 text-xs font-semibold transition ${
                filter === "all"
                  ? "bg-surface text-ink shadow-xs"
                  : "text-stone hover:text-ink"
              }`}
            >
              All Students ({roster.length})
            </button>
            <button
              type="button"
              onClick={() => setFilter("below75")}
              className={`min-h-[38px] rounded-full px-4 text-xs font-semibold transition ${
                filter === "below75"
                  ? "bg-[#882531] text-[#FAF8F5] shadow-xs"
                  : "text-stone hover:text-ink"
              }`}
            >
              Below 75% ({summary.below75Count})
            </button>
          </div>
        </section>

        {/* Desktop Table */}
        <section className="editorial-card mt-5 hidden overflow-hidden rounded-2xl md:block">
          <table className="w-full border-collapse text-left">
            <thead>
              <tr className="border-b border-border-warm bg-[#F5F2EC] text-[11px] font-semibold uppercase tracking-[0.12em] text-stone">
                <th className="px-5 py-3.5">Roll No</th>
                <th className="px-4 py-3.5">Student Name</th>
                <th className="px-4 py-3.5 text-right">Attended</th>
                <th className="px-4 py-3.5 text-right">Subject %</th>
                <th className="px-4 py-3.5 text-right">Overall %</th>
                <th className="px-4 py-3.5">Eligibility</th>
                <th className="px-5 py-3.5 text-right">Adjust</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-border-warm">
              {rows.map(({ student, subj, overall }) => {
                const isLow = subj.total > 0 && subj.percentage < 75;
                return (
                  <tr
                    key={student.id}
                    className={`transition ${
                      isLow
                        ? "bg-[#FDF5F6] hover:bg-[#FBECEF]"
                        : "bg-surface hover:bg-[#FAF8F5]"
                    }`}
                  >
                    <td className="px-5 py-4 font-mono text-xs font-semibold text-navy">
                      {student.roll_no ?? "—"}
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-sm font-medium text-ink">{student.name}</p>
                      <p className="text-xs text-stone">
                        {student.email}
                        {!student.auth_id ? " · pending signup" : ""}
                      </p>
                      {(subj.medical > 0 || subj.fest > 0) && (
                        <div className="mt-1 flex gap-1.5">
                          {subj.medical > 0 ? (
                            <span className="rounded-full bg-[#FDF5E7] px-2 py-0.5 text-[10px] font-medium text-[#8A5A12]">
                              {subj.medical} Medical
                            </span>
                          ) : null}
                          {subj.fest > 0 ? (
                            <span className="rounded-full bg-[#EEF0FA] px-2 py-0.5 text-[10px] font-medium text-[#37417D]">
                              {subj.fest} Fest
                            </span>
                          ) : null}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-4 text-right font-mono text-xs tabular-nums text-stone">
                      {subj.attended} / {subj.total}
                    </td>
                    <td
                      className={`px-4 py-4 text-right font-mono text-sm font-semibold tabular-nums ${
                        isLow ? "text-[#882531]" : "text-ink"
                      }`}
                    >
                      {subj.total > 0 ? formatPct(subj.percentage) : "—"}
                    </td>
                    <td
                      className={`px-4 py-4 text-right font-mono text-xs tabular-nums ${
                        overall.total > 0 && overall.percentage < 75
                          ? "text-[#882531]"
                          : "text-stone"
                      }`}
                    >
                      {overall.total > 0 ? formatPct(overall.percentage) : "—"}
                    </td>
                    <td className="px-4 py-4">
                      <EligibilityPill percentage={subj.percentage} total={subj.total} />
                    </td>
                    <td className="px-5 py-4 text-right">
                      <button
                        type="button"
                        onClick={() => setAdjustStudentId(student.id)}
                        className="inline-flex min-h-[36px] items-center gap-1.5 rounded-full border border-border-warm bg-surface px-3.5 text-xs font-semibold text-ink transition hover:border-navy hover:text-navy"
                      >
                        <SlidersHorizontal className="h-3.5 w-3.5" />
                        Adjust
                      </button>
                    </td>
                  </tr>
                );
              })}
              {rows.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-6 py-12 text-center text-sm text-stone">
                    {roster.length === 0
                      ? `No students enrolled yet. Add a student manually or share join code ${subject.join_code}.`
                      : "No students match the current filter."}
                  </td>
                </tr>
              ) : null}
            </tbody>
          </table>
        </section>

        {/* Mobile Stacked Cards (<768px) */}
        <section className="mt-5 space-y-3 md:hidden">
          {rows.map(({ student, subj, overall }) => {
            const isLow = subj.total > 0 && subj.percentage < 75;
            return (
              <article
                key={student.id}
                className={`rounded-2xl border p-4 shadow-xs ${
                  isLow
                    ? "border-[#E8C5CA] bg-[#FDF5F6]"
                    : "border-border-warm bg-surface"
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="font-mono text-xs font-semibold text-navy">
                      {student.roll_no ?? "—"}
                    </span>
                    <h3 className="mt-0.5 text-base font-medium text-ink">
                      {student.name}
                    </h3>
                  </div>
                  <EligibilityPill percentage={subj.percentage} total={subj.total} />
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 border-y border-border-warm/80 py-3">
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-stone">
                      Attended
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-medium text-ink">
                      {subj.attended} / {subj.total}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-stone">
                      Subject %
                    </p>
                    <p
                      className={`mt-0.5 font-mono text-sm font-semibold ${
                        isLow ? "text-[#882531]" : "text-ink"
                      }`}
                    >
                      {subj.total > 0 ? formatPct(subj.percentage) : "—"}
                    </p>
                  </div>
                  <div>
                    <p className="text-[10px] uppercase tracking-[0.08em] text-stone">
                      Overall %
                    </p>
                    <p className="mt-0.5 font-mono text-xs font-medium text-stone">
                      {overall.total > 0 ? formatPct(overall.percentage) : "—"}
                    </p>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setAdjustStudentId(student.id)}
                  className="mt-3 inline-flex min-h-[44px] w-full items-center justify-center gap-1.5 rounded-xl border border-border-warm bg-surface text-xs font-semibold text-ink transition hover:border-navy"
                >
                  <SlidersHorizontal className="h-3.5 w-3.5" />
                  Adjust Absent Dates
                </button>
              </article>
            );
          })}
        </section>
      </main>

      {/* Slide-over Adjust Drawer */}
      {activeAdjust ? (
        <div
          className="fixed inset-0 z-50 flex justify-end"
          role="dialog"
          aria-modal="true"
          aria-labelledby="adjust-drawer-title"
        >
          <div
            className="absolute inset-0 bg-[#181410]/40 backdrop-blur-[2px]"
            onClick={() => setAdjustStudentId(null)}
          />
          <aside className="animate-drawer-slide relative flex h-full w-full max-w-md flex-col border-l border-border-warm bg-surface shadow-2xl">
            <div className="flex items-start justify-between border-b border-border-warm px-6 py-5">
              <div>
                <p className="font-mono text-xs font-semibold text-navy">
                  {activeAdjust.student.roll_no ?? "—"} · {subject.code}
                </p>
                <h2
                  id="adjust-drawer-title"
                  className="mt-1 font-display text-2xl font-medium text-ink"
                >
                  {activeAdjust.student.name}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setAdjustStudentId(null)}
                aria-label="Close adjustment drawer"
                className="grid h-9 w-9 place-items-center rounded-full text-stone transition hover:bg-canvas hover:text-ink"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <div className="grid grid-cols-2 gap-3 border-b border-border-warm bg-canvas px-6 py-4">
              <div className="rounded-xl border border-border-warm bg-surface p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone">
                  Subject % (Live)
                </p>
                <p
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                    activeAdjust.subj.total > 0 &&
                    activeAdjust.subj.percentage < 75
                      ? "text-[#882531]"
                      : "text-[#1E5238]"
                  }`}
                >
                  {activeAdjust.subj.total > 0
                    ? formatPct(activeAdjust.subj.percentage)
                    : "—"}
                </p>
                <p className="font-mono text-[11px] text-stone">
                  {activeAdjust.subj.attended} / {activeAdjust.subj.total} classes
                </p>
              </div>
              <div className="rounded-xl border border-border-warm bg-surface p-3.5">
                <p className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone">
                  Overall % (Live)
                </p>
                <p
                  className={`mt-1 font-mono text-2xl font-semibold tabular-nums ${
                    activeAdjust.overall.total > 0 &&
                    activeAdjust.overall.percentage < 75
                      ? "text-[#882531]"
                      : "text-[#1E5238]"
                  }`}
                >
                  {activeAdjust.overall.total > 0
                    ? formatPct(activeAdjust.overall.percentage)
                    : "—"}
                </p>
                <p className="font-mono text-[11px] text-stone">
                  {activeAdjust.overall.attended} / {activeAdjust.overall.total}{" "}
                  total
                </p>
              </div>
            </div>

            <div className="flex-1 overflow-y-auto px-6 py-5">
              <p className="text-xs font-semibold uppercase tracking-[0.12em] text-stone">
                Absent & Overridden Dates
              </p>

              {activeAdjust.subj.adjustableSessions.length === 0 ? (
                <p className="mt-4 rounded-xl border border-border-warm bg-canvas p-4 text-sm text-stone">
                  {activeAdjust.subj.total === 0
                    ? "No sessions have been recorded since this student enrolled."
                    : "Every recorded session for this student was marked Present (AI)."}
                </p>
              ) : (
                <div className="mt-3 space-y-3">
                  {activeAdjust.subj.adjustableSessions.map((sess) => {
                    const rowBusy =
                      updatingKey === `${sess.sessionId}:${activeAdjust.student.id}`;
                    return (
                      <div
                        key={sess.sessionId}
                        className="rounded-2xl border border-border-warm bg-canvas p-4"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <div>
                            <p className="font-mono text-xs font-semibold text-ink">
                              {sess.label}
                            </p>
                            <p className="font-mono text-[10px] text-stone">
                              {sess.date}
                            </p>
                          </div>
                          <StatusPill status={sess.status} compact />
                        </div>

                        <div className="mt-3 grid grid-cols-4 gap-1.5">
                          {ADJUST_OPTIONS.map((opt) => {
                            const active = sess.status === opt.status;
                            return (
                              <button
                                key={opt.status}
                                type="button"
                                disabled={rowBusy}
                                onClick={() =>
                                  handleStatusChange(
                                    sess.sessionId,
                                    activeAdjust.student.id,
                                    opt.status
                                  )
                                }
                                className={`min-h-[38px] rounded-xl border text-[11px] font-semibold transition disabled:opacity-60 ${
                                  active
                                    ? opt.status === "absent"
                                      ? "border-[#882531] bg-[#882531] text-[#FAF8F5]"
                                      : "border-navy bg-navy text-[#FAF8F5]"
                                    : "border-border-warm bg-surface text-stone hover:border-[#C7BFAE] hover:text-ink"
                                }`}
                              >
                                {opt.label}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="border-t border-border-warm px-6 py-4">
              <button
                type="button"
                onClick={() => setAdjustStudentId(null)}
                className="min-h-[46px] w-full rounded-full bg-navy text-sm font-semibold text-[#FAF8F5] transition hover:brightness-110"
              >
                Done
              </button>
            </div>
          </aside>
        </div>
      ) : null}

      {/* Add Student Modal */}
      {addOpen ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="add-student-title"
        >
          <div
            className="absolute inset-0 bg-[#181410]/45 backdrop-blur-[3px]"
            onClick={() => setAddOpen(false)}
          />
          <div className="animate-modal-rise relative w-full max-w-md rounded-2xl border border-border-warm bg-surface p-6 shadow-2xl sm:p-7">
            <button
              type="button"
              onClick={() => setAddOpen(false)}
              aria-label="Close add student modal"
              className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-stone transition hover:bg-canvas hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>

            <p className="font-mono text-[11px] font-semibold uppercase tracking-[0.14em] text-navy">
              {subject.code} · Roster Enrollment
            </p>
            <h2
              id="add-student-title"
              className="mt-1 font-display text-2xl font-medium text-ink"
            >
              Add a student
            </h2>
            <p className="mt-1 text-xs leading-relaxed text-stone">
              Pre-register a student before they sign up — when they register
              with the same email, their account links automatically. Or share
              join code{" "}
              <span className="font-mono font-semibold text-navy">
                {subject.join_code}
              </span>
              .
            </p>

            <form onSubmit={handleAddStudentSubmit} className="mt-5 space-y-4">
              <div>
                <label
                  htmlFor="stu-name"
                  className="mb-1.5 block text-xs font-medium text-stone"
                >
                  Student Name
                </label>
                <input
                  id="stu-name"
                  type="text"
                  required
                  value={stuName}
                  onChange={(e) => {
                    setStuName(e.target.value);
                    setAddFeedback(null);
                  }}
                  placeholder="Nisha Deshpande"
                  className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 text-sm text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                />
              </div>

              <div>
                <label
                  htmlFor="stu-roll"
                  className="mb-1.5 block text-xs font-medium text-stone"
                >
                  Roll Number
                </label>
                <input
                  id="stu-roll"
                  type="text"
                  required
                  value={stuRoll}
                  onChange={(e) => {
                    setStuRoll(e.target.value);
                    setAddFeedback(null);
                  }}
                  placeholder="23CS016"
                  className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 font-mono text-sm uppercase text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                />
              </div>

              <div>
                <label
                  htmlFor="stu-email"
                  className="mb-1.5 block text-xs font-medium text-stone"
                >
                  College Email
                </label>
                <input
                  id="stu-email"
                  type="email"
                  required
                  value={stuEmail}
                  onChange={(e) => {
                    setStuEmail(e.target.value);
                    setAddFeedback(null);
                  }}
                  placeholder="nisha.d@college.edu"
                  className="min-h-[44px] w-full rounded-xl border border-border-warm bg-canvas px-3.5 text-sm text-ink outline-none focus:border-navy focus:ring-2 focus:ring-navy/10"
                />
              </div>

              {addFeedback ? (
                <p
                  className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium ${
                    addFeedback.kind === "error"
                      ? "border-[#E8C5CA] bg-[#FBF0F1] text-[#882531]"
                      : "border-[#CBD8E6] bg-[#EDF2F7] text-navy"
                  }`}
                >
                  {addFeedback.text}
                </p>
              ) : null}

              <div className="flex items-center justify-end gap-2.5 pt-1">
                <button
                  type="button"
                  onClick={() => setAddOpen(false)}
                  className="min-h-[44px] rounded-full border border-border-warm px-5 text-sm font-medium text-stone transition hover:text-ink"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={addingStu}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-full bg-navy px-5 text-sm font-semibold text-[#FAF8F5] transition hover:brightness-110 disabled:opacity-60"
                >
                  {addingStu ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    "Enroll Student"
                  )}
                </button>
              </div>
            </form>
          </div>
        </div>
      ) : null}

      <WhatsAppShareModal
        open={shareOpen}
        onClose={() => setShareOpen(false)}
        subjectCode={subject.code}
        subjectTitle={subject.name}
        message={whatsappMessage}
      />
    </div>
  );
}

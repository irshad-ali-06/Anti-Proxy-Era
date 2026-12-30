"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, BookOpen, Loader2, X } from "lucide-react";
import { AttendanceShelf } from "@/components/three/AttendanceShelf";
import { resolveOrCreatePortalUser } from "@/lib/portal-user";
import { createClient } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";

export default function HomePage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);

  const [entryRole, setEntryRole] = useState<Role | null>(null);
  const [fullName, setFullName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [validationError, setValidationError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const openNameModal = useCallback((role: Role) => {
    setEntryRole(role);
    setFullName("");
    setRollNo("");
    setValidationError(null);
    setSubmitting(false);
  }, []);

  const closeNameModal = useCallback(() => {
    if (submitting) return;
    setEntryRole(null);
    setValidationError(null);
  }, [submitting]);

  useEffect(() => {
    if (!entryRole) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") closeNameModal();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [entryRole, closeNameModal]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!entryRole) return;

    const trimmedName = fullName.trim();
    if (!trimmedName) {
      setValidationError("Please enter your full name to continue.");
      return;
    }

    setValidationError(null);
    setSubmitting(true);
    try {
      const res = await resolveOrCreatePortalUser(supabase, {
        role: entryRole,
        name: trimmedName,
        rollNo: entryRole === "student" ? rollNo : null,
      });
      if (!res.user) {
        setValidationError(
          res.error ?? "Could not open the portal. Please try again."
        );
        return;
      }
      router.push(entryRole === "teacher" ? "/teacher" : "/student");
    } finally {
      setSubmitting(false);
    }
  };

  const isTeacher = entryRole === "teacher";

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#C6AE8E]">
      {/* Exact localized 2-volume AshenPress Three.js r181 scene */}
      <AttendanceShelf
        onOpenLogin={openNameModal}
        className="h-full w-full"
      />

      {/* Minimal editorial header floating cleanly above the wall (always clickable above loader) */}
      <header className="pointer-events-none fixed inset-x-0 top-0 z-40 flex items-center justify-between px-5 pt-5 sm:px-8 sm:pt-6">
        <div className="flex items-center gap-3">
          <span
            className="grid h-8 w-8 place-items-center rounded-full bg-[#241A12] text-[#EFE7DA] shadow-sm"
            aria-hidden="true"
          >
            <BookOpen className="h-4 w-4" strokeWidth={1.75} />
          </span>
          <div className="leading-tight">
            <h1 className="font-display text-[20px] font-medium tracking-[0.04em] text-[#241A12] sm:text-[23px]">
              Anti Proxy Era
            </h1>
            <p className="text-[11px] font-medium uppercase tracking-[0.16em] text-[#241A12]/62">
              Choose your volume
            </p>
          </div>
        </div>

        <span className="hidden rounded-full border border-[#241A12]/14 bg-[#F6EFE3]/70 px-3 py-1.5 text-[11px] font-medium tracking-[0.12em] uppercase text-[#241A12]/72 backdrop-blur-sm sm:inline-flex">
          Tap a book to inspect
        </span>
      </header>

      {/* Subtle floating direct portal pills near the bottom edge (z-40 so clickable even during 3D load) */}
      <nav
        aria-label="Direct portal entry"
        className="fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 sm:bottom-7"
      >
        <div className="inline-flex items-center gap-1 rounded-full border border-[#241A12]/14 bg-[#F7F1E6]/88 p-1 shadow-[0_10px_30px_-10px_rgba(36,26,18,0.28)] backdrop-blur-md">
          <button
            type="button"
            onClick={() => openNameModal("teacher")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-semibold tracking-wide text-navy transition hover:bg-navy hover:text-[#FAF8F5] sm:px-5 sm:text-[13px]"
          >
            <span className="h-2 w-2 rounded-full bg-current opacity-85" />
            Teacher Portal
          </button>
          <span className="h-5 w-px bg-[#241A12]/15" aria-hidden="true" />
          <button
            type="button"
            onClick={() => openNameModal("student")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-semibold tracking-wide text-burgundy transition hover:bg-burgundy hover:text-[#FAF8F5] sm:px-5 sm:text-[13px]"
          >
            <span className="h-2 w-2 rounded-full bg-current opacity-85" />
            Student Portal
          </button>
        </div>
      </nav>

      {/* Quick Name Entry Modal (warm-paper editorial style, no passwords/auth) */}
      {entryRole ? (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="quick-entry-title"
        >
          <div
            className="absolute inset-0 bg-[#1B130C]/50 backdrop-blur-[3px]"
            onClick={closeNameModal}
          />
          <div className="animate-modal-rise relative w-full max-w-md rounded-2xl border border-[#DFD6C7] bg-[#FAF7F1] p-6 shadow-[0_28px_70px_-24px_rgba(24,18,12,0.55)] sm:p-7">
            <button
              type="button"
              onClick={closeNameModal}
              aria-label="Close and return to shelf"
              className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-stone transition hover:bg-[#EFEAE0] hover:text-ink"
            >
              <X className="h-4 w-4" />
            </button>

            <span
              className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.14em] ${
                isTeacher
                  ? "border-[#C7D3E3] bg-[#EDF2F7] text-navy"
                  : "border-[#E3C6CA] bg-[#FBF0F1] text-burgundy"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isTeacher ? "bg-navy" : "bg-burgundy"
                }`}
              />
              {isTeacher ? "Teacher Portal" : "Student Portal"}
            </span>

            <h2
              id="quick-entry-title"
              className="mt-3 font-display text-[28px] font-medium leading-tight tracking-tight text-ink"
            >
              {isTeacher ? "Enter your name" : "Introduce yourself"}
            </h2>
            <p className="mt-1.5 text-sm leading-relaxed text-stone">
              {isTeacher
                ? "Enter your full name to open your personal faculty desk. Returning with the same name restores your subjects."
                : "Enter your full name (and optional roll number) to open your student ledger."}
            </p>

            <form onSubmit={handleSubmit} className="mt-5 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="visitor-full-name"
                  className="mb-1.5 block text-xs font-medium text-stone"
                >
                  Full Name <span className="text-[#882531]">*</span>
                </label>
                <input
                  id="visitor-full-name"
                  type="text"
                  autoFocus
                  required
                  value={fullName}
                  onChange={(e) => {
                    setFullName(e.target.value);
                    if (validationError) setValidationError(null);
                  }}
                  placeholder={isTeacher ? "e.g., Dr. Sharma" : "e.g., Aarav Patel"}
                  className={`min-h-[46px] w-full rounded-xl border border-border-warm bg-white px-3.5 text-sm text-ink outline-none transition placeholder:text-[#A9A195] focus:ring-2 ${
                    isTeacher
                      ? "focus:border-navy focus:ring-navy/15"
                      : "focus:border-burgundy focus:ring-burgundy/15"
                  }`}
                />
              </div>

              {!isTeacher ? (
                <div>
                  <label
                    htmlFor="visitor-roll-no"
                    className="mb-1.5 block text-xs font-medium text-stone"
                  >
                    Roll Number{" "}
                    <span className="font-normal text-[#8E897E]">
                      (optional)
                    </span>
                  </label>
                  <input
                    id="visitor-roll-no"
                    type="text"
                    value={rollNo}
                    onChange={(e) => setRollNo(e.target.value.toUpperCase())}
                    placeholder="e.g., 1DS25AI099"
                    className="min-h-[46px] w-full rounded-xl border border-border-warm bg-white px-3.5 font-mono text-sm uppercase text-ink outline-none transition placeholder:font-sans placeholder:normal-case placeholder:text-[#A9A195] focus:border-burgundy focus:ring-2 focus:ring-burgundy/15"
                  />
                </div>
              ) : null}

              {validationError ? (
                <p
                  role="alert"
                  className="rounded-xl border border-[#E8C5CA] bg-[#FBF0F1] px-3.5 py-2.5 text-xs font-medium text-[#882531]"
                >
                  {validationError}
                </p>
              ) : null}

              <button
                type="submit"
                disabled={submitting}
                className={`inline-flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full px-5 text-sm font-semibold text-[#FAF8F5] shadow-sm transition hover:brightness-110 disabled:opacity-60 ${
                  isTeacher ? "bg-navy" : "bg-burgundy"
                }`}
              >
                {submitting ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" />
                    Opening portal…
                  </>
                ) : (
                  <>
                    <span>
                      {isTeacher
                        ? "Enter Teacher Portal"
                        : "Enter Student Portal"}
                    </span>
                    <ArrowRight className="h-4 w-4" />
                  </>
                )}
              </button>
            </form>
          </div>
        </div>
      ) : null}
    </main>
  );
}

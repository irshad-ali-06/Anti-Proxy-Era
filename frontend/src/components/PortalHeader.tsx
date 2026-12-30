"use client";

import Link from "next/link";
import { ArrowLeft, ArrowLeftRight, BookOpen } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { clearActivePortalUser } from "@/lib/portal-user";
import type { Role } from "@/lib/types";

interface PortalHeaderProps {
  role: Role;
  backHref?: string;
  backLabel?: string;
}

export function PortalHeader({ role, backHref, backLabel }: PortalHeaderProps) {
  const isTeacher = role === "teacher";
  const { signOut } = useLedger();

  return (
    <header className="sticky top-0 z-30 border-b border-border-warm bg-canvas/92 backdrop-blur-md">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-4 sm:px-6">
        <div className="flex min-w-0 items-center gap-3">
          <Link
            href={isTeacher ? "/teacher" : "/student"}
            className="flex shrink-0 items-center gap-2.5 text-ink transition-opacity hover:opacity-80"
          >
            <span
              className={`grid h-8 w-8 place-items-center rounded-full text-[#FAF8F5] ${
                isTeacher ? "bg-navy" : "bg-burgundy"
              }`}
              aria-hidden="true"
            >
              <BookOpen className="h-4 w-4" strokeWidth={1.75} />
            </span>
            <span className="font-display text-lg font-medium tracking-tight sm:text-xl">
              Anti Proxy Era
            </span>
          </Link>

          <span
            className={`hidden items-center gap-1.5 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold uppercase tracking-[0.12em] sm:inline-flex ${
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
            {isTeacher ? "Teacher" : "Student"}
          </span>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          {backHref ? (
            <Link
              href={backHref}
              className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-warm bg-surface px-3.5 text-xs font-medium text-ink transition hover:border-[#D4CBC0] hover:bg-[#F4F0E8] sm:text-sm"
            >
              <ArrowLeft className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">{backLabel ?? "Back"}</span>
            </Link>
          ) : null}

          <Link
            href="/"
            onClick={() => {
              clearActivePortalUser();
              void signOut();
            }}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-full border border-border-warm bg-surface px-3.5 text-xs font-medium text-stone transition hover:border-[#D4CBC0] hover:text-ink sm:text-sm"
          >
            <ArrowLeftRight className="h-3.5 w-3.5" />
            <span>Switch Portal</span>
          </Link>
        </div>
      </div>
    </header>
  );
}

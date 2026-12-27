"use client";

import { useCallback, useState } from "react";
import { BookOpen } from "lucide-react";
import { AttendanceShelf } from "@/components/three/AttendanceShelf";
import { TornPaperLoginModal } from "@/components/TornPaperLoginModal";
import type { Role } from "@/data/demo";

export default function HomePage() {
  const [modalOpen, setModalOpen] = useState(false);
  const [loginRole, setLoginRole] = useState<Role>("teacher");
  const [bookOpen, setBookOpen] = useState(false);

  const handleOpenLogin = useCallback((role: Role) => {
    setLoginRole(role);
    setModalOpen(true);
  }, []);

  return (
    <main className="relative h-dvh w-screen overflow-hidden bg-[#C6AE8E]">
      {/* Exact localized 2-volume AshenPress Three.js r181 scene */}
      <AttendanceShelf
        onOpenLogin={handleOpenLogin}
        onBookOpenChange={setBookOpen}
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

      {/* Subtle floating quick-access pills near the bottom edge (z-40 so clickable even during 3D load, hidden when reveal sheet opens) */}
      <nav
        aria-label="Quick portal login"
        className={`fixed inset-x-0 bottom-5 z-40 flex justify-center px-4 transition-all duration-300 sm:bottom-7 ${
          bookOpen
            ? "pointer-events-none translate-y-4 opacity-0"
            : "pointer-events-auto translate-y-0 opacity-100"
        }`}
      >
        <div className="inline-flex items-center gap-1 rounded-full border border-[#241A12]/14 bg-[#F7F1E6]/88 p-1 shadow-[0_10px_30px_-10px_rgba(36,26,18,0.28)] backdrop-blur-md">
          <button
            type="button"
            onClick={() => handleOpenLogin("teacher")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-semibold tracking-wide text-navy transition hover:bg-navy hover:text-[#FAF8F5] sm:px-5 sm:text-[13px]"
          >
            <span className="h-2 w-2 rounded-full bg-current opacity-85" />
            Teacher Login
          </button>
          <span className="h-5 w-px bg-[#241A12]/15" aria-hidden="true" />
          <button
            type="button"
            onClick={() => handleOpenLogin("student")}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-full px-4 text-xs font-semibold tracking-wide text-burgundy transition hover:bg-burgundy hover:text-[#FAF8F5] sm:px-5 sm:text-[13px]"
          >
            <span className="h-2 w-2 rounded-full bg-current opacity-85" />
            Student Login
          </button>
        </div>
      </nav>

      {/* Tactile Torn-Paper Login Modal */}
      <TornPaperLoginModal
        open={modalOpen}
        initialRole={loginRole}
        onClose={() => setModalOpen(false)}
      />
    </main>
  );
}

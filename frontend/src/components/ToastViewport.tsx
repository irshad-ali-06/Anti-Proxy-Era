"use client";

import Link from "next/link";
import { ArrowRight, CheckCircle2, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";

export function ToastViewport() {
  const { toast, dismissToast } = useLedger();
  if (!toast) return null;

  return (
    <div
      className="fixed bottom-5 right-4 left-4 z-50 flex justify-center sm:left-auto sm:right-6 sm:justify-end"
      role="status"
      aria-live="polite"
    >
      <div className="animate-modal-rise flex max-w-md items-center gap-3 rounded-2xl border border-[#3B362E] bg-[#1F1C18] px-4 py-3 text-sm text-[#FAF6EE] shadow-xl">
        <CheckCircle2 className="h-4 w-4 shrink-0 text-[#86CFA4]" />
        <span className="leading-snug">{toast.message}</span>
        {toast.actionHref && toast.actionLabel ? (
          <Link
            href={toast.actionHref}
            onClick={dismissToast}
            className="ml-1 inline-flex shrink-0 items-center gap-1 rounded-full bg-[#FAF6EE] px-3 py-1.5 text-xs font-semibold text-ink transition hover:bg-white"
          >
            {toast.actionLabel}
            <ArrowRight className="h-3 w-3" />
          </Link>
        ) : null}
        <button
          type="button"
          onClick={dismissToast}
          aria-label="Dismiss notification"
          className="ml-0.5 rounded-full p-1 text-[#C5BEB2] transition hover:bg-white/10 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

"use client";

import { useState } from "react";
import { Check, Copy, ExternalLink, MessageCircle, X } from "lucide-react";

interface WhatsAppShareModalProps {
  open: boolean;
  onClose: () => void;
  subjectCode: string;
  subjectTitle: string;
  message: string;
}

export function WhatsAppShareModal({
  open,
  onClose,
  subjectCode,
  subjectTitle,
  message,
}: WhatsAppShareModalProps) {
  const [copied, setCopied] = useState(false);

  if (!open) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(message);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  const whatsappUrl = `https://wa.me/?text=${encodeURIComponent(message)}`;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="wa-share-title"
    >
      <div
        className="absolute inset-0 bg-[#181410]/45 backdrop-blur-[3px]"
        onClick={onClose}
      />
      <div className="animate-modal-rise relative w-full max-w-lg rounded-2xl border border-border-warm bg-surface p-6 shadow-2xl sm:p-7">
        <button
          type="button"
          onClick={onClose}
          aria-label="Close share preview"
          className="absolute right-4 top-4 grid h-9 w-9 place-items-center rounded-full text-stone transition hover:bg-canvas hover:text-ink"
        >
          <X className="h-4 w-4" />
        </button>

        <div className="inline-flex items-center gap-2 rounded-full border border-[#C9DFD2] bg-[#EBF3EE] px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-[#1E5238]">
          <MessageCircle className="h-3.5 w-3.5" />
          WhatsApp Digest Preview
        </div>

        <h2
          id="wa-share-title"
          className="mt-3 font-display text-2xl font-medium text-ink"
        >
          Share {subjectCode} summary
        </h2>
        <p className="mt-1 text-xs text-stone">{subjectTitle}</p>

        <pre className="mt-4 max-h-64 overflow-y-auto whitespace-pre-wrap rounded-2xl border border-border-warm bg-canvas p-4 font-mono text-[12px] leading-relaxed text-ink">
          {message}
        </pre>

        <div className="mt-5 flex flex-wrap items-center justify-end gap-2.5">
          <button
            type="button"
            onClick={handleCopy}
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full border border-border-warm bg-surface px-4 text-xs font-semibold text-ink transition hover:bg-canvas"
          >
            {copied ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#1E5238]" />
                Copied
              </>
            ) : (
              <>
                <Copy className="h-3.5 w-3.5" />
                Copy Message
              </>
            )}
          </button>
          <a
            href={whatsappUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center gap-1.5 rounded-full bg-[#1E5238] px-5 text-xs font-semibold text-[#FAF8F5] transition hover:brightness-110"
          >
            Open WhatsApp
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      </div>
    </div>
  );
}

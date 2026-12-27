"use client";

import { useState } from "react";
import { Check, Copy } from "lucide-react";

interface JoinCodeBadgeProps {
  code: string;
  compact?: boolean;
}

export function JoinCodeBadge({ code, compact = false }: JoinCodeBadgeProps) {
  const [copied, setCopied] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
    } catch {
      // Fallback for restricted clipboard contexts
      const el = document.createElement("textarea");
      el.value = code;
      el.style.position = "fixed";
      el.style.opacity = "0";
      document.body.appendChild(el);
      el.select();
      try {
        document.execCommand("copy");
      } catch {
        // Ignore
      }
      document.body.removeChild(el);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 1800);
  };

  return (
    <div
      className={`inline-flex items-center gap-1.5 rounded-full border border-border-warm bg-canvas ${
        compact ? "py-1 pl-2.5 pr-1" : "py-1 pl-3 pr-1"
      }`}
    >
      <span className="text-[10px] font-semibold uppercase tracking-[0.12em] text-stone">
        Code
      </span>
      <span className="font-mono text-xs font-semibold tracking-[0.1em] text-navy">
        {code}
      </span>
      <button
        type="button"
        onClick={handleCopy}
        title={`Copy join code ${code}`}
        aria-label={`Copy join code ${code}`}
        className={`inline-flex min-h-[28px] items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition ${
          copied
            ? "bg-[#EBF3EE] text-[#1E5238]"
            : "bg-surface text-stone shadow-2xs hover:bg-[#EDE8DE] hover:text-ink"
        }`}
      >
        {copied ? (
          <>
            <Check className="h-3 w-3" />
            <span>Copied</span>
          </>
        ) : (
          <>
            <Copy className="h-3 w-3" />
            <span>Copy</span>
          </>
        )}
      </button>
    </div>
  );
}

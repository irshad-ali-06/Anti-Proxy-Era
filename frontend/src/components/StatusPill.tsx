"use client";

import { AttendanceStatus, STATUS_META } from "@/data/demo";

export function StatusPill({
  status,
  compact = false,
}: {
  status: AttendanceStatus;
  compact?: boolean;
}) {
  const meta = STATUS_META[status];
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${meta.className}`}
    >
      {compact ? meta.shortLabel : meta.label}
    </span>
  );
}

export function EligibilityPill({
  percentage,
  total,
}: {
  percentage: number;
  total?: number;
}) {
  if (total === 0) {
    return (
      <span className="inline-flex items-center rounded-full border border-[#DDD7CB] bg-[#F4F1EA] px-2.5 py-0.5 text-xs font-medium whitespace-nowrap text-stone">
        Enrolled
      </span>
    );
  }
  const eligible = percentage >= 75;
  return (
    <span
      className={`inline-flex items-center rounded-full border px-2.5 py-0.5 text-xs font-medium whitespace-nowrap ${
        eligible
          ? "border-[#C9DFD2] bg-[#EBF3EE] text-[#1E5238]"
          : "border-[#E8C5CA] bg-[#FBF0F1] text-[#882531]"
      }`}
    >
      {eligible ? "Eligible" : "Below 75%"}
    </span>
  );
}

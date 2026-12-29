export type Role = "teacher" | "student";

export type ClassType = "lecture" | "lab";

export type SessionMode = "photo" | "video" | "manual";

export type AttendanceStatus =
  | "present"
  | "manual_present"
  | "voice_present"
  | "absent"
  | "medical"
  | "fest";

export interface UserProfile {
  id: string;
  auth_id: string | null;
  name: string;
  email: string;
  role: Role;
  roll_no: string | null;
  face_embedding: Record<string, unknown> | null;
  face_enrolled_at: string | null;
  voice_embedding: Record<string, unknown> | null;
  voice_enrolled_at: string | null;
  created_at: string;
}

export interface SubjectRow {
  id: string;
  code: string;
  name: string;
  class_type: ClassType;
  join_code: string;
  teacher_id: string;
  created_at: string;
}

export interface EnrollmentRow {
  id: string;
  student_id: string;
  subject_id: string;
  enrolled_at: string;
}

export interface SessionRow {
  id: string;
  subject_id: string;
  teacher_id: string;
  session_date: string; // YYYY-MM-DD
  mode: SessionMode;
  created_at: string;
}

export interface AttendanceRow {
  id: string;
  session_id: string;
  student_id: string;
  status: AttendanceStatus;
  confidence_score: number | null;
  override_note: string | null;
  updated_at: string;
}

export interface SubjectWithData extends SubjectRow {
  enrolledStudents: UserProfile[];
  sessions: Array<
    SessionRow & {
      records: Record<string, AttendanceRow>; // student_id -> row
    }
  >;
}

export const STATUS_META: Record<
  AttendanceStatus,
  { label: string; shortLabel: string; className: string; isPresent: boolean }
> = {
  present: {
    label: "Present (AI)",
    shortLabel: "AI",
    className: "bg-[#EBF3EE] text-[#1E5238] border-[#C9DFD2]",
    isPresent: true,
  },
  manual_present: {
    label: "Manual",
    shortLabel: "Manual",
    className: "bg-[#EDF2F7] text-[#284B6E] border-[#CBD8E6]",
    isPresent: true,
  },
  voice_present: {
    label: "Voice Verified",
    shortLabel: "Voice",
    className: "bg-[#E9F4F2] text-[#1C5B53] border-[#BFDDD8]",
    isPresent: true,
  },
  medical: {
    label: "Medical",
    shortLabel: "Medical",
    className: "bg-[#FDF5E7] text-[#8A5A12] border-[#EFD9AF]",
    isPresent: true,
  },
  fest: {
    label: "Fest / On-Duty",
    shortLabel: "Fest",
    className: "bg-[#EEF0FA] text-[#37417D] border-[#CDD3EC]",
    isPresent: true,
  },
  absent: {
    label: "Absent",
    shortLabel: "Absent",
    className: "bg-[#FBF0F1] text-[#882531] border-[#E8C5CA]",
    isPresent: false,
  },
};

export function generateJoinCode(
  subjectCode: string,
  existingCodes: string[]
): string {
  const existing = new Set(existingCodes.map((c) => c.toUpperCase()));
  const prefix = subjectCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4)
    .padEnd(2, "X");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  for (let attempt = 0; attempt < 50; attempt++) {
    let suffix = "";
    const need = Math.max(0, 6 - prefix.length);
    for (let i = 0; i < need; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const candidate = `${prefix}${suffix}`.slice(0, 6);
    if (!existing.has(candidate)) return candidate;
  }

  let fallback = "";
  for (let i = 0; i < 6; i++) {
    fallback += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return fallback;
}

export interface StudentSubjectStats {
  attended: number;
  total: number;
  percentage: number;
  presentAi: number;
  manual: number;
  medical: number;
  fest: number;
  absent: number;
  adjustableSessions: Array<{
    sessionId: string;
    attendanceId: string | null;
    date: string;
    label: string;
    status: AttendanceStatus;
    overrideNote: string | null;
  }>;
}

export function formatShortDate(iso: string): string {
  const d = new Date(`${iso}T12:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-GB", {
    weekday: "short",
    day: "2-digit",
    month: "short",
  });
}

export function formatPct(val: number): string {
  return Number.isInteger(val) ? `${val}%` : `${val.toFixed(1)}%`;
}

export function computeStudentSubjectStats(
  subject: SubjectWithData,
  studentId: string
): StudentSubjectStats {
  let presentAi = 0;
  let manual = 0;
  let medical = 0;
  let fest = 0;
  let absent = 0;
  let total = 0;
  const adjustableSessions: StudentSubjectStats["adjustableSessions"] = [];

  for (const session of subject.sessions) {
    const rec = session.records[studentId];
    if (!rec) continue;
    total++;
    const status = rec.status;
    if (status === "present") presentAi++;
    else if (status === "manual_present" || status === "voice_present") manual++;
    else if (status === "medical") medical++;
    else if (status === "fest") fest++;
    else absent++;

    if (status !== "present") {
      adjustableSessions.push({
        sessionId: session.id,
        attendanceId: rec.id,
        date: session.session_date,
        label: formatShortDate(session.session_date),
        status,
        overrideNote: rec.override_note,
      });
    }
  }

  const attended = presentAi + manual + medical + fest;
  const percentage = total > 0 ? Math.round((attended / total) * 1000) / 10 : 0;

  return {
    attended,
    total,
    percentage,
    presentAi,
    manual,
    medical,
    fest,
    absent,
    adjustableSessions,
  };
}

export function computeStudentOverallStats(
  subjects: SubjectWithData[],
  studentId: string
): { attended: number; total: number; percentage: number } {
  let attended = 0;
  let total = 0;
  for (const sub of subjects) {
    if (!sub.enrolledStudents.some((s) => s.id === studentId)) continue;
    const stats = computeStudentSubjectStats(sub, studentId);
    attended += stats.attended;
    total += stats.total;
  }
  const percentage = total > 0 ? Math.round((attended / total) * 1000) / 10 : 0;
  return { attended, total, percentage };
}

export function computeSubjectSummary(subject: SubjectWithData): {
  avgPercentage: number;
  below75Count: number;
  totalSessions: number;
} {
  const totalSessions = subject.sessions.length;
  if (totalSessions === 0 || subject.enrolledStudents.length === 0) {
    return { avgPercentage: 100, below75Count: 0, totalSessions };
  }
  let sum = 0;
  let counted = 0;
  let below75Count = 0;
  for (const student of subject.enrolledStudents) {
    const s = computeStudentSubjectStats(subject, student.id);
    if (s.total === 0) continue;
    counted++;
    sum += s.percentage;
    if (s.percentage < 75) below75Count++;
  }
  return {
    avgPercentage: counted > 0 ? Math.round((sum / counted) * 10) / 10 : 100,
    below75Count,
    totalSessions,
  };
}

export function createSampleCaptureDataUrl(
  kind: "photo" | "video",
  index: number
): string {
  const labels = [
    "Lecture Hall A · Front Rows",
    "Lecture Hall A · Mid Tier",
    "Lecture Hall A · Back Rows",
    "AI & ML Lab · Bench 01–04",
  ];
  const caption =
    kind === "video"
      ? "Lab 15s Sweep · Frame Preview"
      : labels[index % labels.length];
  const toneA =
    kind === "video" ? "#213349" : index % 2 === 0 ? "#2A3646" : "#3E3228";
  const toneB =
    kind === "video" ? "#101B29" : index % 2 === 0 ? "#18202B" : "#221A14";
  const seats = Array.from({ length: 12 })
    .map((_, idx) => {
      const col = idx % 4;
      const row = Math.floor(idx / 4);
      const x = 68 + col * 116;
      const y = 104 + row * 68;
      return `
        <rect x="${x}" y="${y}" width="64" height="52" rx="10" fill="rgba(255,255,255,0.08)" stroke="rgba(239,228,204,0.34)" stroke-width="1.2" />
        <circle cx="${x + 32}" cy="${y + 20}" r="11" fill="rgba(239,228,204,0.52)" />
        <path d="M${x + 14} ${y + 46} C${x + 14} ${y + 34}, ${x + 50} ${y + 34}, ${x + 50} ${y + 46}" fill="rgba(239,228,204,0.36)" />
        <rect x="${x - 3}" y="${y - 3}" width="70" height="58" rx="12" fill="none" stroke="rgba(116,184,143,0.75)" stroke-dasharray="6 4" stroke-width="1.4" />
      `;
    })
    .join("");

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 560 360">
    <defs>
      <linearGradient id="bg" x1="0" y1="0" x2="1" y2="1">
        <stop offset="0%" stop-color="${toneA}" />
        <stop offset="100%" stop-color="${toneB}" />
      </linearGradient>
    </defs>
    <rect width="560" height="360" fill="url(#bg)" />
    <rect x="24" y="24" width="512" height="44" rx="8" fill="rgba(255,255,255,0.06)" stroke="rgba(239,228,204,0.22)" />
    <text x="42" y="51" font-family="ui-monospace, Menlo, monospace" font-size="13" fill="#EFE4CC" letter-spacing="1.4">${caption.toUpperCase()}</text>
    <text x="488" y="51" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="11" fill="#89C9A3">READY</text>
    ${seats}
    <text x="42" y="334" font-family="ui-monospace, Menlo, monospace" font-size="11" fill="rgba(239,228,204,0.62)">SAMPLE PREVIEW · ${kind === "video" ? "00:15 HD CLIP" : `CAPTURE #0${index + 1}`}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

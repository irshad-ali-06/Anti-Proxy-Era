export type Role = "teacher" | "student";

export type AttendanceStatus =
  | "present_ai"
  | "manual"
  | "medical"
  | "fest"
  | "absent";

export type SubjectType = "Lecture" | "Lab";

export interface Student {
  id: string;
  rollNo: string;
  name: string;
  email: string;
  baseAiConfidence: number;
  voiceMatchScore: number;
}

export interface SessionRecord {
  id: string;
  date: string; // YYYY-MM-DD
  label: string; // e.g. "Mon, 12 Oct"
  statuses: Record<string, AttendanceStatus>; // studentId -> status
}

export interface Subject {
  id: string;
  code: string;
  title: string;
  type: SubjectType;
  semester: string;
  schedule: string;
  joinCode: string;
  enrolledStudentIds: string[];
  enrolledCount: number;
  sessions: SessionRecord[];
}

export interface StudentEnrollment {
  photos: string[]; // data URLs or sample placeholders
  voiceEnabled: boolean;
  savedAt: string | null;
}

export const ACTIVE_STUDENT_ID = "s3"; // Rohan Deshmukh (23CS003)

export const STUDENTS: Student[] = [
  { id: "s1", rollNo: "23CS001", name: "Aarav Kulkarni", email: "aarav.k@college.edu", baseAiConfidence: 97, voiceMatchScore: 94.2 },
  { id: "s2", rollNo: "23CS002", name: "Diya Nair", email: "diya.n@college.edu", baseAiConfidence: 96, voiceMatchScore: 95.8 },
  { id: "s3", rollNo: "23CS003", name: "Rohan Deshmukh", email: "rohan.d@college.edu", baseAiConfidence: 94, voiceMatchScore: 92.4 },
  { id: "s4", rollNo: "23CS004", name: "Ananya Iyer", email: "ananya.i@college.edu", baseAiConfidence: 98, voiceMatchScore: 96.1 },
  { id: "s5", rollNo: "23CS005", name: "Kabir Verma", email: "kabir.v@college.edu", baseAiConfidence: 91, voiceMatchScore: 89.6 },
  { id: "s6", rollNo: "23CS006", name: "Meera Menon", email: "meera.m@college.edu", baseAiConfidence: 95, voiceMatchScore: 93.7 },
  { id: "s7", rollNo: "23CS007", name: "Vikram Reddy", email: "vikram.r@college.edu", baseAiConfidence: 88, voiceMatchScore: 90.3 },
  { id: "s8", rollNo: "23CS008", name: "Ishita Banerjee", email: "ishita.b@college.edu", baseAiConfidence: 96, voiceMatchScore: 94.9 },
  { id: "s9", rollNo: "23CS009", name: "Siddharth Joshi", email: "siddharth.j@college.edu", baseAiConfidence: 93, voiceMatchScore: 91.5 },
  { id: "s10", rollNo: "23CS010", name: "Kavya Rao", email: "kavya.r@college.edu", baseAiConfidence: 97, voiceMatchScore: 95.2 },
  { id: "s11", rollNo: "23CS011", name: "Pranav Sharma", email: "pranav.s@college.edu", baseAiConfidence: 89, voiceMatchScore: 88.4 },
  { id: "s12", rollNo: "23CS012", name: "Sneha Patel", email: "sneha.p@college.edu", baseAiConfidence: 95, voiceMatchScore: 94.0 },
  { id: "s13", rollNo: "23CS013", name: "Aditya Gupta", email: "aditya.g@college.edu", baseAiConfidence: 92, voiceMatchScore: 90.8 },
  { id: "s14", rollNo: "23CS014", name: "Tanvi Chatterjee", email: "tanvi.c@college.edu", baseAiConfidence: 96, voiceMatchScore: 95.1 },
  { id: "s15", rollNo: "23CS015", name: "Arjun Malhotra", email: "arjun.m@college.edu", baseAiConfidence: 90, voiceMatchScore: 91.2 },
];

export const DEFAULT_ABSENT_IDS = ["s5", "s7", "s11", "s15"];

export const STATUS_META: Record<
  AttendanceStatus,
  { label: string; shortLabel: string; className: string; isPresent: boolean }
> = {
  present_ai: {
    label: "Present (AI)",
    shortLabel: "AI",
    className: "bg-[#EBF3EE] text-[#1E5238] border-[#C9DFD2]",
    isPresent: true,
  },
  manual: {
    label: "Manual",
    shortLabel: "Manual",
    className: "bg-[#EDF2F7] text-[#284B6E] border-[#CBD8E6]",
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

export function isCountedPresent(status: AttendanceStatus): boolean {
  return STATUS_META[status].isPresent;
}

function buildSessions(
  prefix: string,
  dates: Array<{ date: string; label: string }>,
  patterns: Record<string, Record<number, AttendanceStatus>>
): SessionRecord[] {
  return dates.map((d, idx) => {
    const statuses: Record<string, AttendanceStatus> = {};
    for (const student of STUDENTS) {
      statuses[student.id] = patterns[student.id]?.[idx] ?? "present_ai";
    }
    return {
      id: `${prefix}-${idx + 1}`,
      date: d.date,
      label: d.label,
      statuses,
    };
  });
}

const OS_DATES = [
  { date: "2026-10-05", label: "Mon, 05 Oct" },
  { date: "2026-10-07", label: "Wed, 07 Oct" },
  { date: "2026-10-09", label: "Fri, 09 Oct" },
  { date: "2026-10-12", label: "Mon, 12 Oct" },
  { date: "2026-10-14", label: "Wed, 14 Oct" },
  { date: "2026-10-16", label: "Fri, 16 Oct" },
  { date: "2026-10-19", label: "Mon, 19 Oct" },
  { date: "2026-10-21", label: "Wed, 21 Oct" },
  { date: "2026-10-23", label: "Fri, 23 Oct" },
  { date: "2026-10-26", label: "Mon, 26 Oct" },
  { date: "2026-10-28", label: "Wed, 28 Oct" },
  { date: "2026-10-30", label: "Fri, 30 Oct" },
  { date: "2026-11-02", label: "Mon, 02 Nov" },
  { date: "2026-11-04", label: "Wed, 04 Nov" },
  { date: "2026-11-06", label: "Fri, 06 Nov" },
  { date: "2026-11-09", label: "Mon, 09 Nov" },
];

const DBMS_DATES = [
  { date: "2026-10-06", label: "Tue, 06 Oct" },
  { date: "2026-10-08", label: "Thu, 08 Oct" },
  { date: "2026-10-13", label: "Tue, 13 Oct" },
  { date: "2026-10-15", label: "Thu, 15 Oct" },
  { date: "2026-10-20", label: "Tue, 20 Oct" },
  { date: "2026-10-22", label: "Thu, 22 Oct" },
  { date: "2026-10-27", label: "Tue, 27 Oct" },
  { date: "2026-10-29", label: "Thu, 29 Oct" },
  { date: "2026-11-03", label: "Tue, 03 Nov" },
  { date: "2026-11-05", label: "Thu, 05 Nov" },
  { date: "2026-11-10", label: "Tue, 10 Nov" },
  { date: "2026-11-12", label: "Thu, 12 Nov" },
  { date: "2026-11-17", label: "Tue, 17 Nov" },
  { date: "2026-11-19", label: "Thu, 19 Nov" },
];

const LAB_DATES = [
  { date: "2026-10-07", label: "Wed, 07 Oct" },
  { date: "2026-10-14", label: "Wed, 14 Oct" },
  { date: "2026-10-21", label: "Wed, 21 Oct" },
  { date: "2026-10-28", label: "Wed, 28 Oct" },
  { date: "2026-11-04", label: "Wed, 04 Nov" },
  { date: "2026-11-11", label: "Wed, 11 Nov" },
  { date: "2026-11-18", label: "Wed, 18 Nov" },
  { date: "2026-11-25", label: "Wed, 25 Nov" },
  { date: "2026-12-02", label: "Wed, 02 Dec" },
  { date: "2026-12-09", label: "Wed, 09 Dec" },
];

const CN_DATES = [
  { date: "2026-10-05", label: "Mon, 05 Oct" },
  { date: "2026-10-09", label: "Fri, 09 Oct" },
  { date: "2026-10-12", label: "Mon, 12 Oct" },
  { date: "2026-10-16", label: "Fri, 16 Oct" },
  { date: "2026-10-19", label: "Mon, 19 Oct" },
  { date: "2026-10-23", label: "Fri, 23 Oct" },
  { date: "2026-10-26", label: "Mon, 26 Oct" },
  { date: "2026-10-30", label: "Fri, 30 Oct" },
  { date: "2026-11-02", label: "Mon, 02 Nov" },
  { date: "2026-11-06", label: "Fri, 06 Nov" },
  { date: "2026-11-09", label: "Mon, 09 Nov" },
  { date: "2026-11-13", label: "Fri, 13 Nov" },
];

const ALL_STUDENT_IDS = STUDENTS.map((s) => s.id);
const CN_SEEDED_STUDENT_IDS = ALL_STUDENT_IDS.filter((id) => id !== ACTIVE_STUDENT_ID);

export function generateJoinCode(
  subjectCode: string,
  existingCodes: string[]
): string {
  const existing = new Set(existingCodes.map((c) => c.toUpperCase()));
  const cleanPrefix = subjectCode
    .toUpperCase()
    .replace(/[^A-Z0-9]/g, "")
    .slice(0, 4)
    .padEnd(2, "X");
  const alphabet = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

  for (let attempt = 0; attempt < 40; attempt++) {
    let suffix = "";
    const need = 6 - cleanPrefix.length;
    for (let i = 0; i < need; i++) {
      suffix += alphabet[Math.floor(Math.random() * alphabet.length)];
    }
    const candidate = `${cleanPrefix}${suffix}`.slice(0, 6);
    if (!existing.has(candidate)) return candidate;
  }

  let fallback = "";
  for (let i = 0; i < 6; i++) {
    fallback += alphabet[Math.floor(Math.random() * alphabet.length)];
  }
  return fallback;
}

export function getEnrolledStudents(
  subject: Subject,
  allStudents: Student[]
): Student[] {
  const enrolledSet = new Set(subject.enrolledStudentIds);
  return allStudents.filter((s) => enrolledSet.has(s.id));
}

export const INITIAL_SUBJECTS: Subject[] = [
  {
    id: "cs301",
    code: "CS301",
    title: "Operating Systems",
    type: "Lecture",
    semester: "Sem V · Section A",
    schedule: "Mon · Wed · Fri · 09:00",
    joinCode: "CS301A",
    enrolledStudentIds: [...ALL_STUDENT_IDS],
    enrolledCount: ALL_STUDENT_IDS.length,
    sessions: buildSessions("os", OS_DATES, {
      s1: { 4: "manual", 10: "absent" },
      s2: { 6: "fest" },
      s3: { 2: "absent", 5: "medical", 8: "absent", 11: "absent", 14: "absent" }, // 12/16 = 75% (1 medical)
      s4: { 9: "manual" },
      s5: { 1: "absent", 3: "absent", 6: "absent", 9: "absent", 12: "absent", 15: "absent" }, // 10/16 = 62.5%
      s6: { 3: "fest", 12: "absent" },
      s7: { 0: "absent", 4: "absent", 7: "absent", 10: "absent", 13: "absent" }, // 11/16 = 68.8%
      s8: { 7: "medical", 13: "absent" },
      s9: { 2: "absent", 8: "manual", 14: "absent" },
      s10: { 5: "absent" },
      s11: { 1: "absent", 2: "absent", 5: "absent", 8: "absent", 11: "absent", 14: "absent" }, // 10/16 = 62.5%
      s12: { 4: "fest", 9: "absent" },
      s13: { 3: "absent", 10: "absent", 15: "manual" },
      s14: { 6: "absent", 12: "medical" },
      s15: { 0: "absent", 3: "absent", 6: "absent", 9: "absent", 13: "absent" }, // 11/16 = 68.8%
    }),
  },
  {
    id: "cs302",
    code: "CS302",
    title: "Database Systems",
    type: "Lecture",
    semester: "Sem V · Section A",
    schedule: "Tue · Thu · 11:00",
    joinCode: "CS302B",
    enrolledStudentIds: [...ALL_STUDENT_IDS],
    enrolledCount: ALL_STUDENT_IDS.length,
    sessions: buildSessions("dbms", DBMS_DATES, {
      s1: { 5: "absent" },
      s2: { 2: "fest", 8: "manual" },
      s3: { 1: "absent", 4: "fest", 7: "absent" }, // 12/14 = 85.7% (1 fest)
      s4: {},
      s5: { 0: "absent", 3: "absent", 6: "absent", 9: "absent", 12: "absent" }, // 9/14 = 64.3%
      s6: { 7: "medical" },
      s7: { 2: "absent", 5: "absent", 10: "absent", 13: "absent" }, // 10/14 = 71.4%
      s8: { 3: "absent", 9: "absent" },
      s9: { 4: "absent", 11: "manual" },
      s10: { 1: "absent", 8: "absent" },
      s11: { 2: "absent", 5: "absent", 7: "absent", 11: "absent" }, // 10/14 = 71.4%
      s12: { 6: "fest" },
      s13: { 0: "absent", 4: "absent", 10: "absent" },
      s14: { 8: "absent" },
      s15: { 1: "absent", 6: "absent", 9: "absent", 12: "absent" }, // 10/14 = 71.4%
    }),
  },
  {
    id: "cs304",
    code: "CS304",
    title: "AI & ML Lab",
    type: "Lab",
    semester: "Sem V · Batch A1",
    schedule: "Wed · 14:00 – 16:30",
    joinCode: "ML304C",
    enrolledStudentIds: [...ALL_STUDENT_IDS],
    enrolledCount: ALL_STUDENT_IDS.length,
    sessions: buildSessions("aiml", LAB_DATES, {
      s1: {},
      s2: { 3: "manual" },
      s3: { 2: "absent", 5: "absent", 8: "absent" }, // 7/10 = 70% (shortage in this subject!)
      s4: { 4: "fest" },
      s5: { 1: "absent", 4: "absent", 7: "absent" }, // 7/10 = 70%
      s6: { 6: "absent" },
      s7: { 0: "absent", 3: "absent", 6: "absent", 9: "absent" }, // 6/10 = 60%
      s8: { 5: "medical" },
      s9: { 2: "absent" },
      s10: { 7: "absent" },
      s11: { 1: "absent", 5: "absent", 8: "absent" }, // 7/10 = 70%
      s12: {},
      s13: { 4: "absent", 8: "manual" },
      s14: { 3: "absent" },
      s15: { 2: "absent", 6: "absent" },
    }),
  },
  {
    id: "cs305",
    code: "CS305",
    title: "Computer Networks",
    type: "Lecture",
    semester: "Sem V · Section A",
    schedule: "Mon · Fri · 11:30",
    joinCode: "CN305D",
    enrolledStudentIds: [...CN_SEEDED_STUDENT_IDS],
    enrolledCount: CN_SEEDED_STUDENT_IDS.length,
    sessions: buildSessions("cn", CN_DATES, {
      s1: { 7: "absent" },
      s2: {},
      s3: { 3: "absent", 6: "medical", 9: "absent" }, // 10/12 = 83.3% (1 medical)
      s4: { 5: "manual" },
      s5: { 0: "absent", 3: "absent", 6: "absent", 10: "absent" }, // 8/12 = 66.7%
      s6: { 4: "absent", 8: "fest" },
      s7: { 1: "absent", 5: "absent", 8: "absent", 11: "absent" }, // 8/12 = 66.7%
      s8: { 2: "absent" },
      s9: { 7: "absent", 10: "absent" },
      s10: { 4: "manual" },
      s11: { 2: "absent", 6: "absent", 9: "absent" }, // 9/12 = 75%
      s12: { 3: "absent" },
      s13: { 1: "absent", 5: "absent" },
      s14: { 8: "absent", 11: "fest" },
      s15: { 0: "absent", 4: "absent", 7: "absent", 10: "absent" }, // 8/12 = 66.7%
    }),
  },
];

export interface StudentSubjectStats {
  attended: number;
  total: number;
  percentage: number;
  presentAi: number;
  manual: number;
  medical: number;
  fest: number;
  absent: number;
  absentSessions: Array<{ sessionId: string; date: string; label: string; status: AttendanceStatus }>;
}

export function computeStudentSubjectStats(
  subject: Subject,
  studentId: string
): StudentSubjectStats {
  let presentAi = 0;
  let manual = 0;
  let medical = 0;
  let fest = 0;
  let absent = 0;
  let total = 0;
  const absentSessions: StudentSubjectStats["absentSessions"] = [];

  for (const session of subject.sessions) {
    // Skip sessions recorded before a newly enrolled student joined
    if (!(studentId in session.statuses)) continue;
    total++;
    const status = session.statuses[studentId];
    if (status === "present_ai") presentAi++;
    else if (status === "manual") manual++;
    else if (status === "medical") medical++;
    else if (status === "fest") fest++;
    else absent++;

    // Include absent and overridden (non-AI) dates so teachers can review/toggle adjustments
    if (status !== "present_ai") {
      absentSessions.push({
        sessionId: session.id,
        date: session.date,
        label: session.label,
        status,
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
    absentSessions,
  };
}

export function computeStudentOverallStats(
  subjects: Subject[],
  studentId: string
): { attended: number; total: number; percentage: number } {
  let attended = 0;
  let total = 0;
  for (const sub of subjects) {
    if (!sub.enrolledStudentIds.includes(studentId)) continue;
    const stats = computeStudentSubjectStats(sub, studentId);
    attended += stats.attended;
    total += stats.total;
  }
  const percentage = total > 0 ? Math.round((attended / total) * 1000) / 10 : 0;
  return { attended, total, percentage };
}

export function computeSubjectSummary(subject: Subject): {
  avgPercentage: number;
  below75Count: number;
  totalSessions: number;
} {
  const totalSessions = subject.sessions.length;
  const roster = subject.enrolledStudentIds;
  if (totalSessions === 0 || roster.length === 0) {
    return { avgPercentage: 100, below75Count: 0, totalSessions };
  }
  let sum = 0;
  let counted = 0;
  let below75Count = 0;
  for (const studentId of roster) {
    const s = computeStudentSubjectStats(subject, studentId);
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

export function formatPct(val: number): string {
  return Number.isInteger(val) ? `${val}%` : `${val.toFixed(1)}%`;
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

// Inline SVG sample classroom scenes so users can test Step 1 -> Step 2 in one tap
export function createSampleCaptureDataUrl(kind: "photo" | "video", index: number): string {
  const labels = [
    "Lecture Hall A · Front Rows",
    "Lecture Hall A · Mid Tier",
    "Lecture Hall A · Back Rows",
    "AI & ML Lab · Bench 01–04",
  ];
  const caption = kind === "video" ? "Lab 15s Sweep · Frame Preview" : labels[index % labels.length];
  const toneA = kind === "video" ? "#213349" : index % 2 === 0 ? "#2A3646" : "#3E3228";
  const toneB = kind === "video" ? "#101B29" : index % 2 === 0 ? "#18202B" : "#221A14";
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
    <text x="488" y="51" text-anchor="end" font-family="ui-monospace, Menlo, monospace" font-size="11" fill="#89C9A3">11 READY</text>
    ${seats}
    <text x="42" y="334" font-family="ui-monospace, Menlo, monospace" font-size="11" fill="rgba(239,228,204,0.62)">SAMPLE PREVIEW · ${kind === "video" ? "00:15 HD CLIP" : `CAPTURE #0${index + 1}`}</text>
  </svg>`;

  return `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`;
}

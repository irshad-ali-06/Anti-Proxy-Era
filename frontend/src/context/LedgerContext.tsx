"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from "react";
import {
  ACTIVE_STUDENT_ID,
  AttendanceStatus,
  generateJoinCode,
  INITIAL_SUBJECTS,
  Role,
  Student,
  StudentEnrollment,
  STUDENTS,
  Subject,
  SubjectType,
} from "@/data/demo";

interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string;
  actionHref?: string;
}

interface EnrollmentResult {
  ok: boolean;
  error?: string;
  info?: string;
  subject?: Subject;
  student?: Student;
}

interface LedgerContextValue {
  subjects: Subject[];
  students: Student[];
  role: Role | null;
  setRole: (role: Role | null) => void;
  addSubject: (input: {
    code: string;
    title: string;
    type: SubjectType;
    semester: string;
    schedule: string;
  }) => Subject;
  addStudentToSubject: (
    subjectId: string,
    input: { name: string; rollNo: string; email: string }
  ) => EnrollmentResult;
  joinClassByCode: (joinCode: string, studentId?: string) => EnrollmentResult;
  recordSession: (
    subjectId: string,
    date: string,
    label: string,
    statuses: Record<string, AttendanceStatus>
  ) => void;
  updateSessionStatus: (
    subjectId: string,
    sessionId: string,
    studentId: string,
    status: AttendanceStatus
  ) => void;
  enrollment: StudentEnrollment;
  saveEnrollment: (enrollment: StudentEnrollment) => void;
  toast: ToastItem | null;
  showToast: (
    message: string,
    options?: { actionLabel?: string; actionHref?: string }
  ) => void;
  dismissToast: () => void;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

const STORAGE_KEY = "anti-proxy-era-v2";

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const [subjects, setSubjects] = useState<Subject[]>(INITIAL_SUBJECTS);
  const [students, setStudents] = useState<Student[]>(STUDENTS);
  const [role, setRole] = useState<Role | null>(null);
  const [enrollment, setEnrollment] = useState<StudentEnrollment>({
    photos: [],
    voiceEnabled: true,
    savedAt: null,
  });
  const [toast, setToast] = useState<ToastItem | null>(null);
  const [hydrated, setHydrated] = useState(false);

  useEffect(() => {
    try {
      const raw = window.localStorage.getItem(STORAGE_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          subjects?: Subject[];
          students?: Student[];
          role?: Role | null;
          enrollment?: StudentEnrollment;
        };
        if (
          Array.isArray(parsed.subjects) &&
          parsed.subjects.length > 0 &&
          parsed.subjects.every(
            (s) =>
              typeof s.joinCode === "string" &&
              Array.isArray(s.enrolledStudentIds)
          )
        ) {
          setSubjects(parsed.subjects);
        }
        if (Array.isArray(parsed.students) && parsed.students.length > 0) {
          setStudents(parsed.students);
        }
        if (parsed.role === "teacher" || parsed.role === "student") {
          setRole(parsed.role);
        }
        if (parsed.enrollment && Array.isArray(parsed.enrollment.photos)) {
          setEnrollment(parsed.enrollment);
        }
      }
    } catch {
      // Ignore corrupt local state
    } finally {
      setHydrated(true);
    }
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    try {
      window.localStorage.setItem(
        STORAGE_KEY,
        JSON.stringify({ subjects, students, role, enrollment })
      );
    } catch {
      // Ignore storage quota errors
    }
  }, [subjects, students, role, enrollment, hydrated]);

  const showToast = useCallback(
    (
      message: string,
      options?: { actionLabel?: string; actionHref?: string }
    ) => {
      const id = Date.now();
      setToast({
        id,
        message,
        actionLabel: options?.actionLabel,
        actionHref: options?.actionHref,
      });
    },
    []
  );

  const dismissToast = useCallback(() => setToast(null), []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 5500);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const addSubject = useCallback(
    (input: {
      code: string;
      title: string;
      type: SubjectType;
      semester: string;
      schedule: string;
    }): Subject => {
      const cleanCode = input.code.trim().toUpperCase();
      const slug = cleanCode
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, "")
        .slice(0, 12);
      const id = `${slug || "subj"}-${Date.now().toString(36).slice(-4)}`;
      const joinCode = generateJoinCode(
        cleanCode,
        subjects.map((s) => s.joinCode)
      );
      const newSubj: Subject = {
        id,
        code: cleanCode,
        title: input.title.trim(),
        type: input.type,
        semester: input.semester.trim() || "Sem V · Section A",
        schedule: input.schedule.trim() || "Tue · Thu · 10:00",
        joinCode,
        enrolledStudentIds: [],
        enrolledCount: 0,
        sessions: [],
      };
      setSubjects((prev) => [...prev, newSubj]);
      showToast(`Added ${newSubj.code} · Join code ${joinCode}`);
      return newSubj;
    },
    [subjects, showToast]
  );

  const addStudentToSubject = useCallback(
    (
      subjectId: string,
      input: { name: string; rollNo: string; email: string }
    ): EnrollmentResult => {
      const name = input.name.trim();
      const rollNo = input.rollNo.trim().toUpperCase();
      const email = input.email.trim().toLowerCase();

      if (!name || !rollNo || !email) {
        return { ok: false, error: "Please fill in name, roll number, and email." };
      }

      const subject = subjects.find((s) => s.id === subjectId);
      if (!subject) {
        return { ok: false, error: "Subject not found." };
      }

      let student = students.find(
        (s) =>
          s.rollNo.toUpperCase() === rollNo || s.email.toLowerCase() === email
      );

      if (student && subject.enrolledStudentIds.includes(student.id)) {
        return {
          ok: false,
          info: `${student.name} (${student.rollNo}) is already enrolled in ${subject.code}.`,
        };
      }

      if (!student) {
        student = {
          id: `s-${Date.now().toString(36)}`,
          rollNo,
          name,
          email,
          baseAiConfidence: 93,
          voiceMatchScore: 92.0,
        };
        setStudents((prev) => [...prev, student!]);
      }

      const studentId = student.id;
      setSubjects((prev) =>
        prev.map((subj) => {
          if (subj.id !== subjectId) return subj;
          if (subj.enrolledStudentIds.includes(studentId)) return subj;
          const nextIds = [...subj.enrolledStudentIds, studentId];
          return {
            ...subj,
            enrolledStudentIds: nextIds,
            enrolledCount: nextIds.length,
          };
        })
      );

      showToast(`Enrolled ${student.name} (${student.rollNo}) in ${subject.code}`);
      return { ok: true, student, subject };
    },
    [subjects, students, showToast]
  );

  const joinClassByCode = useCallback(
    (rawCode: string, studentId: string = ACTIVE_STUDENT_ID): EnrollmentResult => {
      const normalized = rawCode.trim().toUpperCase();
      if (normalized.length !== 6) {
        return {
          ok: false,
          error: "Enter a valid 6-character class join code (e.g., CN305D).",
        };
      }

      const subject = subjects.find(
        (s) => s.joinCode.toUpperCase() === normalized
      );
      if (!subject) {
        return {
          ok: false,
          error: `No subject matches join code "${normalized}". Double-check with your teacher.`,
        };
      }

      if (subject.enrolledStudentIds.includes(studentId)) {
        return {
          ok: false,
          info: `You are already enrolled in ${subject.code} · ${subject.title}.`,
          subject,
        };
      }

      setSubjects((prev) =>
        prev.map((subj) => {
          if (subj.id !== subject.id) return subj;
          const nextIds = [...subj.enrolledStudentIds, studentId];
          return {
            ...subj,
            enrolledStudentIds: nextIds,
            enrolledCount: nextIds.length,
          };
        })
      );

      showToast(`Joined ${subject.code} · ${subject.title}`);
      return { ok: true, subject };
    },
    [subjects, showToast]
  );

  const recordSession = useCallback(
    (
      subjectId: string,
      date: string,
      label: string,
      statuses: Record<string, AttendanceStatus>
    ) => {
      setSubjects((prev) =>
        prev.map((subj) => {
          if (subj.id !== subjectId) return subj;
          const nextSession = {
            id: `${subj.id}-${Date.now().toString(36)}`,
            date,
            label,
            statuses,
          };
          return { ...subj, sessions: [...subj.sessions, nextSession] };
        })
      );
    },
    []
  );

  const updateSessionStatus = useCallback(
    (
      subjectId: string,
      sessionId: string,
      studentId: string,
      status: AttendanceStatus
    ) => {
      setSubjects((prev) =>
        prev.map((subj) => {
          if (subj.id !== subjectId) return subj;
          return {
            ...subj,
            sessions: subj.sessions.map((sess) => {
              if (sess.id !== sessionId) return sess;
              return {
                ...sess,
                statuses: {
                  ...sess.statuses,
                  [studentId]: status,
                },
              };
            }),
          };
        })
      );
    },
    []
  );

  const saveEnrollment = useCallback(
    (next: StudentEnrollment) => {
      setEnrollment(next);
      showToast("Face enrollment saved for classroom recognition.");
    },
    [showToast]
  );

  return (
    <LedgerContext.Provider
      value={{
        subjects,
        students,
        role,
        setRole,
        addSubject,
        addStudentToSubject,
        joinClassByCode,
        recordSession,
        updateSessionStatus,
        enrollment,
        saveEnrollment,
        toast,
        showToast,
        dismissToast,
      }}
    >
      {children}
    </LedgerContext.Provider>
  );
}

export function useLedger() {
  const ctx = useContext(LedgerContext);
  if (!ctx) {
    throw new Error("useLedger must be used inside LedgerProvider");
  }
  return ctx;
}

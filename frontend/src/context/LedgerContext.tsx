"use client";

import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { usePathname, useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import {
  clearActivePortalUser,
  loadActivePortalProfile,
} from "@/lib/portal-user";
import {
  AttendanceRow,
  AttendanceStatus,
  ClassType,
  generateJoinCode,
  Role,
  SessionMode,
  SessionRow,
  SubjectRow,
  SubjectWithData,
  UserProfile,
} from "@/lib/types";

interface ToastItem {
  id: number;
  message: string;
  actionLabel?: string;
  actionHref?: string;
}

interface ActionResult<T = unknown> {
  ok: boolean;
  error?: string;
  info?: string;
  data?: T;
}

interface LedgerContextValue {
  profile: UserProfile | null;
  role: Role | null;
  subjects: SubjectWithData[];
  loadingAuth: boolean;
  loadingData: boolean;
  refreshData: () => Promise<void>;
  refreshProfile: () => Promise<UserProfile | null>;
  addSubject: (input: {
    code: string;
    name: string;
    classType: ClassType;
  }) => Promise<ActionResult<SubjectRow>>;
  addStudentToSubject: (
    subjectId: string,
    input: { name: string; rollNo: string; email: string }
  ) => Promise<ActionResult<UserProfile>>;
  joinClassByCode: (joinCode: string) => Promise<ActionResult<SubjectRow>>;
  saveAttendanceSession: (input: {
    subjectId: string;
    sessionDate: string;
    mode: SessionMode;
    entries: Array<{
      studentId: string;
      status: AttendanceStatus;
      confidenceScore: number | null;
      overrideNote?: string | null;
    }>;
  }) => Promise<ActionResult<SessionRow>>;
  updateAttendanceStatus: (input: {
    sessionId: string;
    studentId: string;
    status: AttendanceStatus;
    overrideNote?: string | null;
  }) => Promise<ActionResult>;
  saveFaceEnrollment: (input: {
    photoCount: number;
    voiceBackup: boolean;
    faceEmbedding?: Record<string, unknown> | null;
    voiceEmbedding?: Record<string, unknown> | null;
  }) => Promise<ActionResult>;
  signOut: () => Promise<void>;
  toast: ToastItem | null;
  showToast: (
    message: string,
    options?: { actionLabel?: string; actionHref?: string }
  ) => void;
  dismissToast: () => void;
}

const LedgerContext = createContext<LedgerContextValue | null>(null);

export function LedgerProvider({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [subjects, setSubjects] = useState<SubjectWithData[]>([]);
  const [loadingAuth, setLoadingAuth] = useState(true);
  const [loadingData, setLoadingData] = useState(false);
  const [toast, setToast] = useState<ToastItem | null>(null);

  // Derive active portal role from route in temporary login-free mode
  // TODO: restore supabase.auth.getUser() when re-enabling login
  const activeRouteRole: Role | null = pathname.startsWith("/teacher")
    ? "teacher"
    : pathname.startsWith("/student")
    ? "student"
    : null;

  const showToast = useCallback(
    (
      message: string,
      options?: { actionLabel?: string; actionHref?: string }
    ) => {
      setToast({
        id: Date.now(),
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

  const loadDataForProfile = useCallback(
    async (activeProfile: UserProfile | null) => {
      if (!activeProfile) {
        setSubjects([]);
        return;
      }

      setLoadingData(true);
      try {
        if (activeProfile.role === "teacher") {
          const { data: subjectRows, error: subErr } = await supabase
            .from("subjects")
            .select("*")
            .eq("teacher_id", activeProfile.id)
            .order("created_at", { ascending: true });

          if (subErr || !subjectRows || subjectRows.length === 0) {
            setSubjects([]);
            return;
          }

          const subjectIds = subjectRows.map((s) => s.id);

          const [enrollRes, sessionRes] = await Promise.all([
            supabase
              .from("enrollments")
              .select("*")
              .in("subject_id", subjectIds),
            supabase
              .from("sessions")
              .select("*")
              .in("subject_id", subjectIds)
              .order("session_date", { ascending: false })
              .order("created_at", { ascending: false }),
          ]);

          const enrollments = enrollRes.data ?? [];
          const sessions = (sessionRes.data ?? []) as SessionRow[];

          const studentIds = Array.from(
            new Set(enrollments.map((e) => e.student_id))
          );
          const sessionIds = sessions.map((s) => s.id);

          const [studentsRes, attendanceRes] = await Promise.all([
            studentIds.length > 0
              ? supabase
                  .from("users")
                  .select("*")
                  .in("id", studentIds)
                  .order("roll_no", { ascending: true })
                  .order("name", { ascending: true })
              : Promise.resolve({ data: [] as UserProfile[] }),
            sessionIds.length > 0
              ? supabase
                  .from("attendance")
                  .select("*")
                  .in("session_id", sessionIds)
              : Promise.resolve({ data: [] as AttendanceRow[] }),
          ]);

          const studentById = new Map<string, UserProfile>();
          for (const st of (studentsRes.data ?? []) as UserProfile[]) {
            studentById.set(st.id, st);
          }

          const recordsBySession = new Map<
            string,
            Record<string, AttendanceRow>
          >();
          for (const row of (attendanceRes.data ?? []) as AttendanceRow[]) {
            let bucket = recordsBySession.get(row.session_id);
            if (!bucket) {
              bucket = {};
              recordsBySession.set(row.session_id, bucket);
            }
            bucket[row.student_id] = row;
          }

          const composed: SubjectWithData[] = (subjectRows as SubjectRow[]).map(
            (sub) => {
              const enrolledStudents = enrollments
                .filter((e) => e.subject_id === sub.id)
                .map((e) => studentById.get(e.student_id))
                .filter((x): x is UserProfile => Boolean(x))
                .sort((a, b) =>
                  (a.roll_no ?? a.name).localeCompare(b.roll_no ?? b.name)
                );

              const subSessions = sessions
                .filter((sess) => sess.subject_id === sub.id)
                .map((sess) => ({
                  ...sess,
                  records: recordsBySession.get(sess.id) ?? {},
                }));

              return {
                ...sub,
                enrolledStudents,
                sessions: subSessions,
              };
            }
          );

          setSubjects(composed);
        } else {
          // Student view — strictly own enrollments, subjects, sessions, and attendance
          const { data: enrollments } = await supabase
            .from("enrollments")
            .select("*")
            .eq("student_id", activeProfile.id);

          const subjectIds = (enrollments ?? []).map((e) => e.subject_id);
          if (subjectIds.length === 0) {
            setSubjects([]);
            return;
          }

          const [subjectsRes, sessionsRes, attendanceRes] = await Promise.all([
            supabase
              .from("subjects")
              .select("*")
              .in("id", subjectIds)
              .order("created_at", { ascending: true }),
            supabase
              .from("sessions")
              .select("*")
              .in("subject_id", subjectIds)
              .order("session_date", { ascending: false })
              .order("created_at", { ascending: false }),
            supabase
              .from("attendance")
              .select("*")
              .eq("student_id", activeProfile.id),
          ]);

          const recordsBySession = new Map<
            string,
            Record<string, AttendanceRow>
          >();
          for (const row of (attendanceRes.data ?? []) as AttendanceRow[]) {
            recordsBySession.set(row.session_id, { [activeProfile.id]: row });
          }

          const sessions = (sessionsRes.data ?? []) as SessionRow[];
          const composed: SubjectWithData[] = (
            (subjectsRes.data ?? []) as SubjectRow[]
          ).map((sub) => ({
            ...sub,
            enrolledStudents: [activeProfile],
            sessions: sessions
              .filter((sess) => sess.subject_id === sub.id)
              .map((sess) => ({
                ...sess,
                records: recordsBySession.get(sess.id) ?? {},
              })),
          }));

          setSubjects(composed);
        }
      } finally {
        setLoadingData(false);
      }
    },
    [supabase]
  );

  // TODO: restore supabase.auth.getUser() when re-enabling login
  const refreshProfile = useCallback(async (): Promise<UserProfile | null> => {
    if (!activeRouteRole) {
      setProfile(null);
      setSubjects([]);
      return null;
    }

    const activeProfile = await loadActivePortalProfile(supabase, activeRouteRole);
    setProfile(activeProfile);
    if (!activeProfile) {
      setSubjects([]);
      router.replace("/");
      return null;
    }
    await loadDataForProfile(activeProfile);
    return activeProfile;
  }, [activeRouteRole, supabase, loadDataForProfile, router]);

  const refreshData = useCallback(async () => {
    await loadDataForProfile(profile);
  }, [loadDataForProfile, profile]);

  useEffect(() => {
    let active = true;
    if (!activeRouteRole) {
      setProfile(null);
      setSubjects([]);
      setLoadingAuth(false);
      return;
    }

    // Avoid redundant refetch when navigating between /teacher and /teacher/subjects/*
    if (profile && profile.role === activeRouteRole) {
      setLoadingAuth(false);
      return;
    }

    setLoadingAuth(true);
    (async () => {
      try {
        const resolved = await loadActivePortalProfile(supabase, activeRouteRole);
        if (!active) return;
        if (!resolved) {
          setProfile(null);
          setSubjects([]);
          router.replace("/");
          return;
        }
        setProfile(resolved);
        await loadDataForProfile(resolved);
      } finally {
        if (active) setLoadingAuth(false);
      }
    })();

    return () => {
      active = false;
    };
  }, [activeRouteRole, profile, supabase, loadDataForProfile, router]);

  const addSubject = useCallback(
    async (input: {
      code: string;
      name: string;
      classType: ClassType;
    }): Promise<ActionResult<SubjectRow>> => {
      const teacher =
        profile?.role === "teacher"
          ? profile
          : await loadActivePortalProfile(supabase, "teacher");
      if (!teacher) {
        return { ok: false, error: "Please enter your name from the home shelf first." };
      }

      const cleanCode = input.code.trim().toUpperCase();
      const cleanName = input.name.trim();
      if (!cleanCode || !cleanName) {
        return { ok: false, error: "Subject code and name are required." };
      }

      const joinCode = generateJoinCode(
        cleanCode,
        subjects.map((s) => s.join_code)
      );

      const { data, error } = await supabase
        .from("subjects")
        .insert({
          code: cleanCode,
          name: cleanName,
          class_type: input.classType,
          join_code: joinCode,
          teacher_id: teacher.id,
        })
        .select("*")
        .single();

      if (error) {
        return { ok: false, error: error.message };
      }

      await loadDataForProfile(teacher);
      showToast(`Added ${cleanCode} · Join code ${joinCode}`);
      return { ok: true, data: data as SubjectRow };
    },
    [profile, subjects, supabase, loadDataForProfile, showToast]
  );

  const addStudentToSubject = useCallback(
    async (
      subjectId: string,
      input: { name: string; rollNo: string; email: string }
    ): Promise<ActionResult<UserProfile>> => {
      const teacher =
        profile?.role === "teacher"
          ? profile
          : await loadActivePortalProfile(supabase, "teacher");
      if (!teacher) {
        return { ok: false, error: "Please enter your name from the home shelf first." };
      }

      const name = input.name.trim();
      const rollNo = input.rollNo.trim().toUpperCase();
      const email = input.email.trim().toLowerCase();

      if (!name || !rollNo || !email) {
        return {
          ok: false,
          error: "Please fill in student name, roll number, and email.",
        };
      }

      const { data: existingList } = await supabase
        .from("users")
        .select("*")
        .eq("role", "student")
        .or(`email.eq.${email},roll_no.eq.${rollNo}`);

      let student = (existingList?.[0] as UserProfile | undefined) ?? null;

      if (!student) {
        const { data: created, error: createErr } = await supabase
          .from("users")
          .insert({
            auth_id: null,
            name,
            email,
            roll_no: rollNo,
            role: "student",
          })
          .select("*")
          .single();

        if (createErr) {
          return { ok: false, error: createErr.message };
        }
        student = created as UserProfile;
      }

      const { error: enrollErr } = await supabase.from("enrollments").insert({
        student_id: student.id,
        subject_id: subjectId,
      });

      if (enrollErr) {
        if (enrollErr.code === "23505") {
          return {
            ok: false,
            info: `${student.name} (${student.roll_no ?? student.email}) is already enrolled in this subject.`,
          };
        }
        return { ok: false, error: enrollErr.message };
      }

      await loadDataForProfile(teacher);
      showToast(
        `Enrolled ${student.name} (${student.roll_no ?? student.email})`
      );
      return { ok: true, data: student };
    },
    [profile, supabase, loadDataForProfile, showToast]
  );

  // Direct join-code query works seamlessly in login-free mode (no auth.uid() dependency)
  // TODO: switch back to join_subject_by_code RPC when re-enabling login
  const joinClassByCode = useCallback(
    async (rawCode: string): Promise<ActionResult<SubjectRow>> => {
      const student =
        profile?.role === "student"
          ? profile
          : await loadActivePortalProfile(supabase, "student");
      if (!student) {
        return { ok: false, error: "Please enter your name from the home shelf first." };
      }

      const normalized = rawCode.trim().toUpperCase();
      if (normalized.length < 4) {
        return {
          ok: false,
          error: "Enter a valid 6-character class join code.",
        };
      }

      const { data: subjectRow, error: subErr } = await supabase
        .from("subjects")
        .select("*")
        .ilike("join_code", normalized)
        .maybeSingle();

      if (subErr) {
        return { ok: false, error: subErr.message };
      }

      if (!subjectRow) {
        return {
          ok: false,
          error: `No subject matches join code "${normalized}".`,
        };
      }

      const { error: enrollErr } = await supabase.from("enrollments").insert({
        student_id: student.id,
        subject_id: subjectRow.id,
      });

      if (enrollErr) {
        if (enrollErr.code === "23505") {
          return {
            ok: false,
            info: `You are already enrolled in ${subjectRow.code} · ${subjectRow.name}.`,
          };
        }
        return { ok: false, error: enrollErr.message };
      }

      await loadDataForProfile(student);
      showToast(`Joined ${subjectRow.code} · ${subjectRow.name}`);
      return { ok: true, data: subjectRow as SubjectRow };
    },
    [profile, supabase, loadDataForProfile, showToast]
  );

  const saveAttendanceSession = useCallback(
    async (input: {
      subjectId: string;
      sessionDate: string;
      mode: SessionMode;
      entries: Array<{
        studentId: string;
        status: AttendanceStatus;
        confidenceScore: number | null;
        overrideNote?: string | null;
      }>;
    }): Promise<ActionResult<SessionRow>> => {
      const teacher =
        profile?.role === "teacher"
          ? profile
          : await loadActivePortalProfile(supabase, "teacher");
      if (!teacher) {
        return { ok: false, error: "Please enter your name from the home shelf first." };
      }

      const { data: session, error: sessErr } = await supabase
        .from("sessions")
        .insert({
          subject_id: input.subjectId,
          teacher_id: teacher.id,
          session_date: input.sessionDate,
          mode: input.mode,
        })
        .select("*")
        .single();

      if (sessErr || !session) {
        return {
          ok: false,
          error: sessErr?.message ?? "Could not create attendance session.",
        };
      }

      if (input.entries.length > 0) {
        const rows = input.entries.map((entry) => ({
          session_id: session.id,
          student_id: entry.studentId,
          status: entry.status,
          confidence_score: entry.confidenceScore,
          override_note: entry.overrideNote ?? null,
        }));

        const { error: attErr } = await supabase
          .from("attendance")
          .insert(rows);

        if (attErr) {
          return { ok: false, error: attErr.message };
        }
      }

      await loadDataForProfile(teacher);
      return { ok: true, data: session as SessionRow };
    },
    [profile, supabase, loadDataForProfile]
  );

  const updateAttendanceStatus = useCallback(
    async (input: {
      sessionId: string;
      studentId: string;
      status: AttendanceStatus;
      overrideNote?: string | null;
    }): Promise<ActionResult> => {
      const teacher =
        profile?.role === "teacher"
          ? profile
          : await loadActivePortalProfile(supabase, "teacher");
      if (!teacher) {
        return { ok: false, error: "Please enter your name from the home shelf first." };
      }

      const { error } = await supabase.from("attendance").upsert(
        {
          session_id: input.sessionId,
          student_id: input.studentId,
          status: input.status,
          override_note: input.overrideNote ?? null,
        },
        { onConflict: "session_id,student_id" }
      );

      if (error) {
        return { ok: false, error: error.message };
      }

      await loadDataForProfile(teacher);
      return { ok: true };
    },
    [profile, supabase, loadDataForProfile]
  );

  const saveFaceEnrollment = useCallback(
    async (input: {
      photoCount: number;
      voiceBackup: boolean;
      faceEmbedding?: Record<string, unknown> | null;
      voiceEmbedding?: Record<string, unknown> | null;
    }): Promise<ActionResult> => {
      const student =
        profile?.role === "student"
          ? profile
          : await loadActivePortalProfile(supabase, "student");
      if (!student) {
        return { ok: false, error: "Please enter your name from the home shelf first." };
      }

      const nowIso = new Date().toISOString();
      const updatePayload: Record<string, unknown> = {
        face_enrolled_at: nowIso,
        face_embedding:
          input.faceEmbedding ?? {
            mock: true,
            photoCount: input.photoCount,
            voiceBackup: input.voiceBackup,
            enrolledAt: nowIso,
          },
      };

      if (input.voiceEmbedding) {
        updatePayload.voice_embedding = input.voiceEmbedding;
        updatePayload.voice_enrolled_at = nowIso;
      }

      const { data, error } = await supabase
        .from("users")
        .update(updatePayload)
        .eq("id", student.id)
        .select("*")
        .single();

      if (error) {
        return { ok: false, error: error.message };
      }

      setProfile(data as UserProfile);
      showToast(
        input.voiceEmbedding
          ? "Face & voice enrollment saved to your profile."
          : "Face enrollment saved to your profile."
      );
      return { ok: true };
    },
    [profile, supabase, showToast]
  );

  // Clears active visitor profile cookie & localStorage; TODO: restore supabase.auth.signOut() when re-enabling login
  const signOut = useCallback(async () => {
    clearActivePortalUser();
    setProfile(null);
    setSubjects([]);
  }, []);

  return (
    <LedgerContext.Provider
      value={{
        profile,
        role: profile?.role ?? activeRouteRole,
        subjects,
        loadingAuth,
        loadingData,
        refreshData,
        refreshProfile,
        addSubject,
        addStudentToSubject,
        joinClassByCode,
        saveAttendanceSession,
        updateAttendanceStatus,
        saveFaceEnrollment,
        signOut,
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

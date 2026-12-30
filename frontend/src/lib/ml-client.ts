import type { UserProfile } from "@/lib/types";

export const USE_MOCK_ML = process.env.NEXT_PUBLIC_USE_MOCK_ML !== "false";
export const ML_API_URL = (
  process.env.NEXT_PUBLIC_ML_API_URL || "http://localhost:8000"
).replace(/\/$/, "");

export interface RecognitionResultItem {
  studentId: string;
  detected: boolean;
  confidenceScore: number | null; // 0..100 scale
  similarity?: number | null;
  matchedFrames?: number;
}

export interface RecognitionDetailedResponse {
  results: RecognitionResultItem[];
  facesDetected: number;
  framesAnalyzed: number;
  filteredBlurryFrames: number;
  enrolledCount: number;
  matchedCount: number;
  model: string;
  warnings: string[];
}

export interface RecognitionRequest {
  subjectId: string;
  mode: "photo" | "video";
  roster: UserProfile[];
  files?: File[];
}

export interface MlHealthStatus {
  online: boolean;
  model?: string;
  detector?: string;
  device?: string;
}

export interface FaceEnrollResponse {
  ok: boolean;
  embedding: Record<string, unknown>;
  faces_found: number;
  photos_received: number;
  quality_score: number;
  warnings: string[];
}

export interface VoiceEnrollResponse {
  ok: boolean;
  embedding: Record<string, unknown>;
}

export interface VoiceVerifyResponse {
  ok: boolean;
  verified: boolean;
  similarity: number;
  confidence_score: number;
  threshold: number;
  duration_sec: number;
  model: string;
  note: string;
}

function sleep(ms: number) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function deterministicConfidence(seed: string): number {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) % 1000;
  }
  return 89 + (hash % 10); // 89–98%
}

function formatFetchError(err: unknown, fallback: string): Error {
  if (err instanceof TypeError) {
    return new Error(
      `ML recognition server is offline at ${ML_API_URL}. Start it with ./start.sh (port 8000) and try again.`
    );
  }
  if (err instanceof Error && err.name === "AbortError") {
    return new Error(
      `ML recognition server at ${ML_API_URL} timed out. Please try again.`
    );
  }
  return err instanceof Error ? err : new Error(fallback);
}

async function readErrorDetail(res: Response): Promise<string> {
  try {
    const body = (await res.json()) as { detail?: string; error?: string };
    if (body?.detail) return body.detail;
    if (body?.error) return body.error;
  } catch {
    // ignore non-JSON error body
  }
  return `ML service returned HTTP ${res.status}.`;
}

export async function checkMlHealth(): Promise<MlHealthStatus> {
  if (USE_MOCK_ML) {
    return { online: true, model: "mock-preview", device: "browser" };
  }
  try {
    const controller = new AbortController();
    const timer = window.setTimeout(() => controller.abort(), 2500);
    try {
      const res = await fetch(`${ML_API_URL}/health`, {
        method: "GET",
        signal: controller.signal,
        cache: "no-store",
      });
      if (!res.ok) return { online: false };
      const data = (await res.json()) as {
        status?: string;
        ready?: boolean;
        model?: string;
        detector?: string;
        device?: string;
      };
      return {
        online:
          data.status === "ok" &&
          data.ready === true &&
          typeof data.model === "string" &&
          data.model.length > 0,
        model: data.model,
        detector: data.detector,
        device: data.device,
      };
    } finally {
      window.clearTimeout(timer);
    }
  } catch {
    return { online: false };
  }
}

export async function enrollFacePhotos(
  files: File[],
  studentId?: string
): Promise<FaceEnrollResponse> {
  if (files.length === 0) {
    throw new Error("Please upload at least 1 real portrait photo.");
  }
  const formData = new FormData();
  if (studentId) formData.append("student_id", studentId);
  files.slice(0, 3).forEach((f) => formData.append("files", f));

  let res: Response;
  try {
    res = await fetch(`${ML_API_URL}/enroll-face`, {
      method: "POST",
      body: formData,
    });
  } catch (err) {
    throw formatFetchError(err, "Face enrollment request failed.");
  }

  if (!res.ok) {
    throw new Error(await readErrorDetail(res));
  }
  return (await res.json()) as FaceEnrollResponse;
}

export async function enrollVoiceSample(
  audio: File | Blob,
  studentId?: string
): Promise<VoiceEnrollResponse> {
  const formData = new FormData();
  if (studentId) formData.append("student_id", studentId);
  const filename = audio instanceof File ? audio.name : "voice-enroll.wav";
  formData.append("file", audio, filename);

  let res: Response;
  try {
    res = await fetch(`${ML_API_URL}/enroll-voice`, {
      method: "POST",
      body: formData,
    });
  } catch (err) {
    throw formatFetchError(err, "Voice enrollment request failed.");
  }

  if (!res.ok) {
    throw new Error(await readErrorDetail(res));
  }
  return (await res.json()) as VoiceEnrollResponse;
}

export async function verifyVoiceSample(
  audio: File | Blob,
  enrolledEmbedding: Record<string, unknown>,
  studentId?: string
): Promise<VoiceVerifyResponse> {
  const formData = new FormData();
  if (studentId) formData.append("student_id", studentId);
  formData.append(
    "enrolled_embedding_json",
    JSON.stringify(enrolledEmbedding)
  );
  const filename = audio instanceof File ? audio.name : "voice-probe.wav";
  formData.append("file", audio, filename);

  let res: Response;
  try {
    res = await fetch(`${ML_API_URL}/verify-voice`, {
      method: "POST",
      body: formData,
    });
  } catch (err) {
    throw formatFetchError(err, "Voice verification request failed.");
  }

  if (!res.ok) {
    throw new Error(await readErrorDetail(res));
  }
  return (await res.json()) as VoiceVerifyResponse;
}

export async function runAttendanceRecognitionDetailed(
  req: RecognitionRequest
): Promise<RecognitionDetailedResponse> {
  if (USE_MOCK_ML) {
    await sleep(1200);
    const total = req.roster.length;
    const absentTarget = total <= 1 ? 0 : Math.max(1, Math.round(total * 0.25));

    const results: RecognitionResultItem[] = req.roster.map((student, idx) => {
      const isAbsent = absentTarget > 0 && idx >= total - absentTarget;
      if (isAbsent) {
        return {
          studentId: student.id,
          detected: false,
          confidenceScore: null,
        };
      }
      return {
        studentId: student.id,
        detected: true,
        confidenceScore: deterministicConfidence(
          `${req.subjectId}:${student.id}`
        ),
      };
    });

    const matched = results.filter((r) => r.detected).length;
    return {
      results,
      facesDetected: matched,
      framesAnalyzed: req.files?.length || 1,
      filteredBlurryFrames: 0,
      enrolledCount: total,
      matchedCount: matched,
      model: "mock-preview",
      warnings: [],
    };
  }

  const realFiles = req.files ?? [];
  if (realFiles.length === 0) {
    throw new Error(
      req.mode === "photo"
        ? "Upload at least 1 real classroom photo before running live AI recognition."
        : "Upload a real lab video clip (MP4, MOV, or WebM) before running live AI recognition."
    );
  }

  const formData = new FormData();
  formData.append("subject_id", req.subjectId);
  formData.append("mode", req.mode);
  formData.append(
    "roster_json",
    JSON.stringify(
      req.roster.map((s) => ({
        student_id: s.id,
        name: s.name,
        roll_no: s.roll_no,
        face_embedding: s.face_embedding,
      }))
    )
  );
  realFiles.forEach((file) => formData.append("files", file));

  let res: Response;
  try {
    res = await fetch(`${ML_API_URL}/recognize`, {
      method: "POST",
      body: formData,
    });
  } catch (err) {
    throw formatFetchError(err, "Recognition request failed.");
  }

  if (!res.ok) {
    throw new Error(await readErrorDetail(res));
  }

  const data = (await res.json()) as {
    results: Array<{
      student_id: string;
      detected: boolean;
      confidence_score: number | null;
      similarity?: number | null;
      matched_frames?: number;
    }>;
    faces_detected?: number;
    frames_analyzed?: number;
    filtered_blurry_frames?: number;
    enrolled_count?: number;
    matched_count?: number;
    model?: string;
    warnings?: string[];
  };

  return {
    results: data.results.map((r) => ({
      studentId: r.student_id,
      detected: r.detected,
      confidenceScore: r.confidence_score,
      similarity: r.similarity ?? null,
      matchedFrames: r.matched_frames ?? 0,
    })),
    facesDetected: data.faces_detected ?? 0,
    framesAnalyzed: data.frames_analyzed ?? realFiles.length,
    filteredBlurryFrames: data.filtered_blurry_frames ?? 0,
    enrolledCount: data.enrolled_count ?? 0,
    matchedCount:
      data.matched_count ?? data.results.filter((r) => r.detected).length,
    model: data.model ?? "sface-2021dec",
    warnings: data.warnings ?? [],
  };
}

export async function runAttendanceRecognition(
  req: RecognitionRequest
): Promise<RecognitionResultItem[]> {
  const detailed = await runAttendanceRecognitionDetailed(req);
  return detailed.results;
}

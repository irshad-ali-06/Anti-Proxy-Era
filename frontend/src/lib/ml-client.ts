import type { UserProfile } from "@/lib/types";

export const USE_MOCK_ML = process.env.NEXT_PUBLIC_USE_MOCK_ML !== "false";
export const ML_API_URL =
  process.env.NEXT_PUBLIC_ML_API_URL || "http://localhost:8000";

export interface RecognitionResultItem {
  studentId: string;
  detected: boolean;
  confidenceScore: number | null; // 0..100 scale
}

export interface RecognitionRequest {
  subjectId: string;
  mode: "photo" | "video";
  roster: UserProfile[];
  files?: File[];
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

/**
 * Clean ML seam for Branch 2 (`ml-service/`).
 * While `USE_MOCK_ML === true`, simulates classroom recognition locally so
 * "Save Session" persists real sessions & attendance rows into Supabase.
 */
export async function runAttendanceRecognition(
  req: RecognitionRequest
): Promise<RecognitionResultItem[]> {
  if (USE_MOCK_ML) {
    await sleep(1200);
    const total = req.roster.length;
    const absentTarget = total <= 1 ? 0 : Math.max(1, Math.round(total * 0.25));

    return req.roster.map((student, idx) => {
      // Spread simulated absences naturally across the roster
      const isAbsent =
        absentTarget > 0 && idx >= total - absentTarget;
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
  }

  // Real FastAPI ML service hook (implemented in Branch 2)
  const formData = new FormData();
  formData.append("subject_id", req.subjectId);
  formData.append("mode", req.mode);
  (req.files ?? []).forEach((file) => formData.append("files", file));

  const res = await fetch(`${ML_API_URL}/recognize`, {
    method: "POST",
    body: formData,
  });

  if (!res.ok) {
    throw new Error(`Recognition service returned HTTP ${res.status}`);
  }

  const data = (await res.json()) as {
    results: Array<{
      student_id: string;
      detected: boolean;
      confidence_score: number | null;
    }>;
  };

  return data.results.map((r) => ({
    studentId: r.student_id,
    detected: r.detected,
    confidenceScore: r.confidence_score,
  }));
}

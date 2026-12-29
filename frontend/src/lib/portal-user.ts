import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role, UserProfile } from "@/lib/types";

// TODO: restore supabase.auth.getUser() when re-enabling login
export const DEFAULT_TEACHER_PROFILE = {
  email: "irshadteacher@gmail.com",
  name: "Irshad Ali",
  role: "teacher" as const,
  roll_no: null,
};

export const DEFAULT_STUDENT_PROFILE = {
  email: "irshadstudent@gmail.com",
  name: "irshad",
  role: "student" as const,
  roll_no: "1DS25AI040",
};

/**
 * Fetches (or creates if missing) the active default profile row from public.users
 * so both portals open directly without requiring authentication.
 * // TODO: restore supabase.auth.getUser() when re-enabling login
 */
export async function getDefaultPortalUser(
  supabase: SupabaseClient,
  role: Role
): Promise<UserProfile | null> {
  const defaults =
    role === "teacher" ? DEFAULT_TEACHER_PROFILE : DEFAULT_STUDENT_PROFILE;

  const { data: existing, error: selectErr } = await supabase
    .from("users")
    .select("*")
    .ilike("email", defaults.email)
    .maybeSingle();

  if (existing && !selectErr) {
    const row = existing as UserProfile;
    // Keep default student role/roll_no consistent if previously created differently
    if (
      role === "student" &&
      (row.role !== "student" || row.roll_no !== defaults.roll_no)
    ) {
      const { data: updated } = await supabase
        .from("users")
        .update({
          name: row.name || defaults.name,
          role: "student",
          roll_no: defaults.roll_no,
        })
        .eq("id", row.id)
        .select("*")
        .single();
      if (updated) return updated as UserProfile;
    }
    return row;
  }

  const { data: inserted, error: insertErr } = await supabase
    .from("users")
    .insert({
      auth_id: null,
      name: defaults.name,
      email: defaults.email,
      role: defaults.role,
      roll_no: defaults.roll_no,
    })
    .select("*")
    .single();

  if (insertErr || !inserted) {
    console.error("Failed to load default portal user:", insertErr);
    return null;
  }

  return inserted as UserProfile;
}

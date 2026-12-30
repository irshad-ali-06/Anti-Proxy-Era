import type { SupabaseClient } from "@supabase/supabase-js";
import type { Role, UserProfile } from "@/lib/types";

export const ACTIVE_USER_KEY = "ape_active_user";
export const ACTIVE_USER_COOKIE = "ape_active_user";
const COOKIE_MAX_AGE_SECONDS = 60 * 60 * 24 * 7; // 7 days

export interface ActivePortalUser {
  id: string;
  name: string;
  role: Role;
  roll_no: string | null;
}

function escapeLikePattern(value: string): string {
  return value.replace(/[\\%_]/g, "\\$&");
}

function buildPlaceholderEmail(name: string, role: Role): string {
  const slug =
    name
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-+|-+$/g, "")
      .slice(0, 32) || role;
  const rand =
    typeof crypto !== "undefined" && typeof crypto.randomUUID === "function"
      ? crypto.randomUUID().slice(0, 8)
      : Math.random().toString(36).slice(2, 10);
  return `${slug}-${rand}@${role}.local`;
}

function parseActiveUser(raw: string | null | undefined): ActivePortalUser | null {
  if (!raw) return null;
  try {
    const parsed = JSON.parse(raw) as Partial<ActivePortalUser>;
    if (
      typeof parsed?.id === "string" &&
      parsed.id.length > 0 &&
      typeof parsed?.name === "string" &&
      parsed.name.trim().length > 0 &&
      (parsed?.role === "teacher" || parsed?.role === "student")
    ) {
      return {
        id: parsed.id,
        name: parsed.name.trim(),
        role: parsed.role,
        roll_no:
          typeof parsed.roll_no === "string" && parsed.roll_no.trim().length > 0
            ? parsed.roll_no.trim().toUpperCase()
            : null,
      };
    }
  } catch {
    // ignore malformed storage/cookie values
  }
  return null;
}

function readCookieValue(name: string): string | null {
  if (typeof document === "undefined") return null;
  const prefix = `${name}=`;
  const parts = document.cookie.split(";");
  for (const part of parts) {
    const trimmed = part.trim();
    if (trimmed.startsWith(prefix)) {
      return decodeURIComponent(trimmed.slice(prefix.length));
    }
  }
  return null;
}

export function saveActivePortalUser(user: ActivePortalUser): void {
  if (typeof window === "undefined") return;
  const payload = JSON.stringify({
    id: user.id,
    name: user.name,
    role: user.role,
    roll_no: user.roll_no ?? null,
  });
  try {
    window.localStorage.setItem(ACTIVE_USER_KEY, payload);
  } catch {
    // ignore storage quota/privacy errors
  }
  try {
    document.cookie = `${ACTIVE_USER_COOKIE}=${encodeURIComponent(
      payload
    )}; path=/; max-age=${COOKIE_MAX_AGE_SECONDS}; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

export function readActivePortalUser(
  expectedRole?: Role
): ActivePortalUser | null {
  if (typeof window === "undefined") return null;

  let user: ActivePortalUser | null = null;
  try {
    user = parseActiveUser(window.localStorage.getItem(ACTIVE_USER_KEY));
  } catch {
    user = null;
  }

  if (!user) {
    user = parseActiveUser(readCookieValue(ACTIVE_USER_COOKIE));
  }

  if (!user) return null;
  if (expectedRole && user.role !== expectedRole) return null;
  return user;
}

export function clearActivePortalUser(): void {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.removeItem(ACTIVE_USER_KEY);
  } catch {
    // ignore storage errors
  }
  try {
    document.cookie = `${ACTIVE_USER_COOKIE}=; path=/; max-age=0; SameSite=Lax`;
  } catch {
    // ignore cookie errors
  }
}

/**
 * Finds an existing public.users row matching this visitor's role and name
 * (or roll_no for students when provided), or creates a fresh row with an
 * internal unique placeholder email so no database schema change is required.
 */
export async function resolveOrCreatePortalUser(
  supabase: SupabaseClient,
  input: { role: Role; name: string; rollNo?: string | null }
): Promise<{ user: UserProfile | null; error?: string }> {
  const cleanName = input.name.trim();
  const cleanRoll =
    input.role === "student" && input.rollNo?.trim()
      ? input.rollNo.trim().toUpperCase()
      : null;

  if (!cleanName) {
    return { user: null, error: "Please enter your full name." };
  }

  let existing: UserProfile | null = null;

  if (input.role === "teacher") {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("role", "teacher")
      .ilike("name", escapeLikePattern(cleanName))
      .order("created_at", { ascending: true })
      .limit(1);

    if (error) {
      return { user: null, error: error.message };
    }
    existing = (data?.[0] as UserProfile | undefined) ?? null;
  } else if (cleanRoll) {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("role", "student")
      .ilike("roll_no", escapeLikePattern(cleanRoll))
      .order("created_at", { ascending: true })
      .limit(1);

    if (error) {
      return { user: null, error: error.message };
    }
    existing = (data?.[0] as UserProfile | undefined) ?? null;
  } else {
    const { data, error } = await supabase
      .from("users")
      .select("*")
      .eq("role", "student")
      .ilike("name", escapeLikePattern(cleanName))
      .order("created_at", { ascending: true })
      .limit(1);

    if (error) {
      return { user: null, error: error.message };
    }
    existing = (data?.[0] as UserProfile | undefined) ?? null;
  }

  if (existing) {
    saveActivePortalUser({
      id: existing.id,
      name: existing.name,
      role: existing.role,
      roll_no: existing.roll_no,
    });
    return { user: existing };
  }

  const placeholderEmail = buildPlaceholderEmail(cleanName, input.role);
  const { data: inserted, error: insertErr } = await supabase
    .from("users")
    .insert({
      auth_id: null,
      name: cleanName,
      email: placeholderEmail,
      role: input.role,
      roll_no: cleanRoll,
    })
    .select("*")
    .single();

  if (insertErr || !inserted) {
    return {
      user: null,
      error: insertErr?.message ?? "Could not create your portal profile.",
    };
  }

  const created = inserted as UserProfile;
  saveActivePortalUser({
    id: created.id,
    name: created.name,
    role: created.role,
    roll_no: created.roll_no,
  });
  return { user: created };
}

/**
 * Loads the currently active visitor's full profile row from public.users
 * strictly for the requested role. Returns null when no name has been entered
 * yet (never falls back to any hardcoded person).
 */
export async function loadActivePortalProfile(
  supabase: SupabaseClient,
  role: Role
): Promise<UserProfile | null> {
  const active = readActivePortalUser(role);
  if (!active) return null;

  const { data, error } = await supabase
    .from("users")
    .select("*")
    .eq("id", active.id)
    .eq("role", role)
    .maybeSingle();

  if (error || !data) {
    clearActivePortalUser();
    return null;
  }

  const row = data as UserProfile;
  saveActivePortalUser({
    id: row.id,
    name: row.name,
    role: row.role,
    roll_no: row.roll_no,
  });
  return row;
}

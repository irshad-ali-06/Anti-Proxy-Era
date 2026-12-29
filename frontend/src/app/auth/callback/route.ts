import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function GET(request: Request) {
  const { searchParams, origin } = new URL(request.url);
  const code = searchParams.get("code");
  const requestedRole = searchParams.get("role");
  const validRole =
    requestedRole === "teacher" || requestedRole === "student"
      ? requestedRole
      : null;

  if (code) {
    const supabase = await createClient();
    const { data, error } = await supabase.auth.exchangeCodeForSession(code);

    if (!error && data.user) {
      const displayName =
        (data.user.user_metadata?.full_name as string | undefined) ||
        (data.user.user_metadata?.name as string | undefined) ||
        null;

      const { data: profile } = await supabase.rpc("ensure_user_profile", {
        p_role: validRole,
        p_name: displayName,
        p_roll_no: null,
      });

      const resolvedRole =
        (profile as { role?: string } | null)?.role ?? validRole ?? "student";
      return NextResponse.redirect(
        `${origin}${resolvedRole === "teacher" ? "/teacher" : "/student"}`
      );
    }
  }

  return NextResponse.redirect(`${origin}/?auth=error`);
}

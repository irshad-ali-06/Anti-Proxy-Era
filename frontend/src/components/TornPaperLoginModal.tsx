"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight, Loader2, X } from "lucide-react";
import { useLedger } from "@/context/LedgerContext";
import { createClient } from "@/lib/supabase/client";
import type { Role } from "@/lib/types";

interface TornPaperLoginModalProps {
  open: boolean;
  initialRole: Role;
  onClose: () => void;
}

export function TornPaperLoginModal({
  open,
  initialRole,
  onClose,
}: TornPaperLoginModalProps) {
  const router = useRouter();
  const { refreshProfile } = useLedger();

  const [selectedRole, setSelectedRole] = useState<Role>(initialRole);
  const [mode, setMode] = useState<"signin" | "register">("signin");
  const [name, setName] = useState("");
  const [rollNo, setRollNo] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<{
    kind: "error" | "info";
    text: string;
  } | null>(null);

  useEffect(() => {
    setSelectedRole(initialRole);
    setFeedback(null);
  }, [initialRole, open]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const isTeacher = selectedRole === "teacher";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setFeedback(null);
    setBusy(true);

    try {
      const supabase = createClient();

      if (mode === "register") {
        if (!name.trim()) {
          setFeedback({ kind: "error", text: "Please enter your full name." });
          return;
        }
        if (selectedRole === "student" && !rollNo.trim()) {
          setFeedback({
            kind: "error",
            text: "Please enter your Roll Number.",
          });
          return;
        }

        const { data, error } = await supabase.auth.signUp({
          email: email.trim().toLowerCase(),
          password,
          options: {
            data: {
              name: name.trim(),
              role: selectedRole,
              roll_no:
                selectedRole === "student" ? rollNo.trim().toUpperCase() : null,
            },
          },
        });

        if (error) {
          setFeedback({ kind: "error", text: error.message });
          return;
        }

        if (!data.session) {
          setFeedback({
            kind: "info",
            text: "Account created. Check your email to confirm your address, then sign in.",
          });
          setMode("signin");
          return;
        }

        const profile = await refreshProfile();
        onClose();
        router.push(
          (profile?.role ?? selectedRole) === "teacher" ? "/teacher" : "/student"
        );
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: email.trim().toLowerCase(),
          password,
        });

        if (error) {
          setFeedback({ kind: "error", text: error.message });
          return;
        }

        const profile = await refreshProfile();
        onClose();
        router.push(
          (profile?.role ?? selectedRole) === "teacher" ? "/teacher" : "/student"
        );
      }
    } finally {
      setBusy(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setFeedback(null);
    setBusy(true);
    try {
      const supabase = createClient();
      const { data, error } = await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: `${window.location.origin}/auth/callback?role=${selectedRole}`,
          skipBrowserRedirect: true,
        },
      });
      if (error || !data?.url) {
        setFeedback({
          kind: "error",
          text:
            error?.message ??
            "Could not start Google sign-in. Check Supabase Auth provider settings.",
        });
        return;
      }

      // Verify provider is enabled before navigating away to avoid raw JSON error screens
      const checkRes = await fetch(data.url, { redirect: "manual" });
      if (checkRes.type === "opaqueredirect" || checkRes.status === 302) {
        window.location.href = data.url;
        return;
      }
      if (!checkRes.ok) {
        const body = (await checkRes.json().catch(() => null)) as {
          msg?: string;
        } | null;
        setFeedback({
          kind: "info",
          text:
            body?.msg?.includes("not enabled")
              ? "Google Sign-In is not enabled in Supabase Auth yet. Enable Google under Authentication → Providers, or sign in with Email & Password."
              : body?.msg ??
                "Google Sign-In is unavailable right now. Please use Email & Password.",
        });
        return;
      }

      window.location.href = data.url;
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
      role="dialog"
      aria-modal="true"
      aria-labelledby="login-modal-title"
    >
      {/* Warm dimmed veil */}
      <div
        className="absolute inset-0 bg-[#231910]/48 backdrop-blur-[5px] transition-opacity"
        onClick={onClose}
      />

      {/* Torn-paper card wrapper */}
      <div className="animate-modal-rise relative max-h-[92vh] w-full max-w-[440px] overflow-y-auto">
        {/* Deckle torn top edge SVG */}
        <svg
          viewBox="0 0 440 18"
          preserveAspectRatio="none"
          className="block h-[16px] w-full text-[#F4EFE6] drop-shadow-[0_-2px_6px_rgba(36,26,18,0.12)]"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M0,18 L0,11 L14,13 L26,7 L41,12 L58,6 L72,11 L90,5 L108,12 L123,8 L139,13 L154,6 L172,11 L188,4 L205,12 L222,7 L237,13 L254,5 L270,10 L289,6 L305,12 L322,7 L338,11 L356,5 L373,12 L389,7 L406,11 L423,6 L440,12 L440,18 Z"
          />
        </svg>

        <div className="paper-grain relative border-x border-[#E2D9C9] px-6 pt-5 pb-6 shadow-[0_28px_70px_-18px_rgba(28,19,12,0.45),0_8px_20px_-6px_rgba(28,19,12,0.20)] sm:px-8 sm:pt-6 sm:pb-7">
          <button
            type="button"
            onClick={onClose}
            aria-label="Close login modal"
            className="absolute right-4 top-3 grid h-9 w-9 place-items-center rounded-full text-stone transition hover:bg-[#18181B]/6 hover:text-ink"
          >
            <X className="h-4 w-4" />
          </button>

          {/* Header */}
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-stone">
            {isTeacher
              ? "Volume I · Faculty Edition"
              : "Volume II · Student Edition"}
          </p>
          <h2
            id="login-modal-title"
            className="mt-1.5 font-display text-[32px] font-medium leading-[1.08] tracking-tight text-ink"
          >
            {mode === "signin" ? "Open your ledger" : "Create your profile"}
          </h2>
          <p className="mt-1.5 text-sm leading-relaxed text-stone">
            {isTeacher
              ? "Manage subjects, AI classroom captures, overrides, and exports."
              : "Enroll your face once and review subject-wise 75% eligibility."}
          </p>

          {/* Role switcher */}
          <div className="mt-5 grid grid-cols-2 rounded-full border border-[#DDD4C4] bg-[#EBE4D6]/80 p-1">
            {(["teacher", "student"] as const).map((r) => {
              const active = selectedRole === r;
              return (
                <button
                  key={r}
                  type="button"
                  onClick={() => {
                    setSelectedRole(r);
                    setFeedback(null);
                  }}
                  className={`min-h-[40px] rounded-full text-sm font-medium transition ${
                    active
                      ? r === "teacher"
                        ? "bg-navy text-[#FAF8F5] shadow-sm"
                        : "bg-burgundy text-[#FAF8F5] shadow-sm"
                      : "text-stone hover:text-ink"
                  }`}
                >
                  {r === "teacher" ? "Teacher" : "Student"}
                </button>
              );
            })}
          </div>

          {/* Sign In / Register tabs */}
          <div className="mt-5 flex gap-5 border-b border-[#E2D9C9]">
            <button
              type="button"
              onClick={() => {
                setMode("signin");
                setFeedback(null);
              }}
              className={`pb-2.5 text-sm font-medium transition ${
                mode === "signin"
                  ? "border-b-2 border-ink text-ink"
                  : "text-stone hover:text-ink"
              }`}
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => {
                setMode("register");
                setFeedback(null);
              }}
              className={`pb-2.5 text-sm font-medium transition ${
                mode === "register"
                  ? "border-b-2 border-ink text-ink"
                  : "text-stone hover:text-ink"
              }`}
            >
              Register
            </button>
          </div>

          <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
            {mode === "register" ? (
              <>
                <div>
                  <label
                    htmlFor="login-name"
                    className="mb-1.5 block text-xs font-medium tracking-wide text-stone"
                  >
                    Full Name
                  </label>
                  <input
                    id="login-name"
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={
                      isTeacher ? "Prof. Ananya Rao" : "Rohan Deshmukh"
                    }
                    className="min-h-[44px] w-full rounded-xl border border-[#DBD2C1] bg-white/90 px-3.5 text-sm text-ink outline-none transition placeholder:text-[#9D978C] focus:border-ink focus:ring-2 focus:ring-ink/10"
                  />
                </div>

                {selectedRole === "student" ? (
                  <div>
                    <label
                      htmlFor="login-roll"
                      className="mb-1.5 block text-xs font-medium tracking-wide text-stone"
                    >
                      Roll Number
                    </label>
                    <input
                      id="login-roll"
                      type="text"
                      required
                      value={rollNo}
                      onChange={(e) => setRollNo(e.target.value.toUpperCase())}
                      placeholder="23CS003"
                      className="min-h-[44px] w-full rounded-xl border border-[#DBD2C1] bg-white/90 px-3.5 font-mono text-sm uppercase text-ink outline-none transition placeholder:text-[#9D978C] focus:border-burgundy focus:ring-2 focus:ring-burgundy/10"
                    />
                  </div>
                ) : null}
              </>
            ) : null}

            <div>
              <label
                htmlFor="login-email"
                className="mb-1.5 block text-xs font-medium tracking-wide text-stone"
              >
                College Email
              </label>
              <input
                id="login-email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                placeholder={
                  isTeacher ? "faculty@college.edu" : "student@college.edu"
                }
                className="min-h-[44px] w-full rounded-xl border border-[#DBD2C1] bg-white/90 px-3.5 text-sm text-ink outline-none transition placeholder:text-[#9D978C] focus:border-ink focus:ring-2 focus:ring-ink/10"
              />
            </div>

            <div>
              <label
                htmlFor="login-password"
                className="mb-1.5 block text-xs font-medium tracking-wide text-stone"
              >
                Password
              </label>
              <input
                id="login-password"
                type="password"
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                placeholder="At least 6 characters"
                className="min-h-[44px] w-full rounded-xl border border-[#DBD2C1] bg-white/90 px-3.5 text-sm text-ink outline-none transition placeholder:text-[#9D978C] focus:border-ink focus:ring-2 focus:ring-ink/10"
              />
            </div>

            {feedback ? (
              <p
                className={`rounded-xl border px-3.5 py-2.5 text-xs font-medium leading-relaxed ${
                  feedback.kind === "error"
                    ? "border-[#E8C5CA] bg-[#FBF0F1] text-[#882531]"
                    : "border-[#CBD8E6] bg-[#EDF2F7] text-navy"
                }`}
              >
                {feedback.text}
              </p>
            ) : null}

            <button
              type="submit"
              disabled={busy}
              className={`mt-2 flex min-h-[48px] w-full items-center justify-center gap-2 rounded-full text-sm font-semibold text-[#FAF8F5] shadow-md transition hover:-translate-y-0.5 hover:brightness-110 active:translate-y-0 disabled:opacity-60 ${
                isTeacher ? "bg-navy" : "bg-burgundy"
              }`}
            >
              {busy ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <>
                  {mode === "signin"
                    ? `Sign In as ${isTeacher ? "Teacher" : "Student"}`
                    : `Register as ${isTeacher ? "Teacher" : "Student"}`}
                  <ArrowRight className="h-4 w-4" />
                </>
              )}
            </button>
          </form>

          <div className="my-4 flex items-center gap-3">
            <span className="h-px flex-1 bg-[#DED5C4]" />
            <span className="text-[11px] uppercase tracking-[0.14em] text-stone">
              or
            </span>
            <span className="h-px flex-1 bg-[#DED5C4]" />
          </div>

          <button
            type="button"
            disabled={busy}
            onClick={handleGoogleSignIn}
            className="flex min-h-[46px] w-full items-center justify-center gap-2.5 rounded-full border border-[#D8CEBC] bg-white/95 text-sm font-medium text-ink shadow-xs transition hover:border-[#C5BA9F] hover:bg-white disabled:opacity-60"
          >
            <svg viewBox="0 0 24 24" className="h-4 w-4" aria-hidden="true">
              <path
                fill="#4285F4"
                d="M23.52 12.27c0-.85-.08-1.68-.22-2.48H12v4.69h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.83z"
              />
              <path
                fill="#34A853"
                d="M12 24c3.24 0 5.95-1.07 7.94-2.9l-3.88-3c-1.07.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.1A12 12 0 0 0 12 24z"
              />
              <path
                fill="#FBBC05"
                d="M5.28 14.3a7.2 7.2 0 0 1 0-4.6V6.6H1.27a12 12 0 0 0 0 10.8l4.01-3.1z"
              />
              <path
                fill="#EA4335"
                d="M12 4.75c1.76 0 3.34.61 4.58 1.8l3.43-3.43C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.27 6.6l4.01 3.1c.95-2.84 3.6-4.95 6.72-4.95z"
              />
            </svg>
            Continue with Google
          </button>

          <p className="mt-4 text-center text-[11px] leading-relaxed text-stone">
            Secured by Supabase Auth · Role-isolated portals
          </p>
        </div>

        {/* Deckle torn bottom edge SVG */}
        <svg
          viewBox="0 0 440 18"
          preserveAspectRatio="none"
          className="block h-[14px] w-full text-[#EAE2D3] drop-shadow-[0_6px_8px_rgba(36,26,18,0.16)]"
          aria-hidden="true"
        >
          <path
            fill="currentColor"
            d="M0,0 L440,0 L440,7 L426,12 L410,6 L393,13 L376,7 L360,11 L342,6 L325,13 L309,7 L292,12 L275,6 L258,11 L241,7 L224,13 L208,6 L191,12 L174,7 L157,11 L140,6 L124,13 L107,7 L91,12 L74,6 L57,11 L40,7 L23,12 L8,6 L0,11 Z"
          />
        </svg>
      </div>
    </div>
  );
}

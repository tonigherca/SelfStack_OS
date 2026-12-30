"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ThemeToggle } from "@/components/ThemeToggle";
import { getBackendClient, hasBackendConfig } from "@/lib/backend-client";
import {
  loadLocalWorkspace,
  syncFullWorkspaceToCloud,
} from "@/lib/workspace-store";

type AuthMode = "signin" | "signup" | "forgot" | "reset";

function friendlyAuthError(code?: string, fallback?: string): string {
  switch (code) {
    case "INVALID_EMAIL_OR_PASSWORD":
      return "That email and password combination didn't match. Double-check and try again.";
    case "USER_ALREADY_EXISTS":
    case "USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL":
      return "An account with this email already exists — try signing in instead.";
    case "PASSWORD_TOO_SHORT":
      return "Password must be at least 8 characters.";
    case "INVALID_EMAIL":
      return "Please enter a valid email address.";
    case "INVALID_TOKEN":
    case "TOKEN_EXPIRED":
      return "That password reset link has expired or was already used. Request a fresh one below.";
    case "over_request_rate_limit":
      return "Too many email requests in a minute — please wait 60 seconds and try again.";
    default:
      return fallback || "Authentication failed. Please try again.";
  }
}

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<AuthMode>("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [resetToken, setResetToken] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    let active = true;

    // Detect ?token= from Amplify Gen 3 password reset email link
    if (typeof window !== "undefined") {
      const params = new URLSearchParams(window.location.search);
      const token = params.get("token");
      if (token) {
        setResetToken(token);
        setMode("reset");
      }
    }

    async function check() {
      if (!hasBackendConfig()) {
        setChecking(false);
        return;
      }
      try {
        const { data } = await getBackendClient().auth.getSession();
        if (active && data?.session?.user?.email) {
          setSignedInEmail(data.session.user.email);
        }
      } catch {
        // Ignore
      } finally {
        if (active) setChecking(false);
      }
    }
    check();
    return () => {
      active = false;
    };
  }, []);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setNotice(null);

    if (!hasBackendConfig()) {
      setError(
        "Amplify backend is not connected in this local environment. You can still use Onboarding or Sample Mode directly.",
      );
      return;
    }

    setLoading(true);
    try {
      const backend = getBackendClient();

      if (mode === "forgot") {
        const redirectTo =
          typeof window !== "undefined"
            ? `${window.location.origin}/auth`
            : undefined;
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const authAny = backend.auth as any;
        const res = await authAny.requestPasswordReset({
          email: email.trim(),
          redirectTo,
        });
        if (res?.error) {
          setError(
            friendlyAuthError(
              res.error.code,
              res.error.message || "Could not send password reset email.",
            ),
          );
          return;
        }
        setNotice(
          "If an account exists for that email, we sent a password reset link (valid for 1 hour). Check your inbox or spam folder.",
        );
        return;
      }

      if (mode === "reset") {
        if (!resetToken) {
          setError("Missing reset token. Please request a fresh reset link.");
          setMode("forgot");
          return;
        }
        if (password !== confirmPassword) {
          setError("Passwords do not match.");
          return;
        }
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        const authAny = backend.auth as any;
        const res = await authAny.resetPassword({
          token: resetToken,
          newPassword: password,
        });
        if (res?.error) {
          setError(
            friendlyAuthError(
              res.error.code,
              res.error.message || "Could not reset password.",
            ),
          );
          return;
        }
        setResetToken(null);
        setPassword("");
        setConfirmPassword("");
        if (typeof window !== "undefined") {
          window.history.replaceState({}, "", "/auth");
        }
        setNotice("Password updated. Sign in with your new password.");
        setMode("signin");
        return;
      }

      if (mode === "signup") {
        const res = await backend.auth.signUp.email({
          email: email.trim(),
          password,
          name: name.trim() || email.split("@")[0],
        });
        if (res.error) {
          setError(
            friendlyAuthError(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (res.error as any).code,
              res.error.message || "Could not create account.",
            ),
          );
          return;
        }
        const signInRes = await backend.auth.signIn.email({
          email: email.trim(),
          password,
        });
        if (signInRes.error) {
          setError(
            friendlyAuthError(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (signInRes.error as any).code,
              "Account created — please sign in with your password.",
            ),
          );
          setMode("signin");
          return;
        }
      } else {
        const res = await backend.auth.signIn.email({
          email: email.trim(),
          password,
        });
        if (res.error) {
          setError(
            friendlyAuthError(
              // eslint-disable-next-line @typescript-eslint/no-explicit-any
              (res.error as any).code,
              "Invalid email or password.",
            ),
          );
          return;
        }
      }

      // Migrate any local onboarding progress up to Amplify Postgres automatically
      const local = loadLocalWorkspace();
      if (local && local.mode === "live") {
        await syncFullWorkspaceToCloud(local);
      }
      router.push(local?.onboardingCompleted ? "/studio" : "/onboarding");
    } catch (err) {
      setError(err instanceof Error ? err.message : "Authentication failed.");
    } finally {
      setLoading(false);
    }
  }

  async function handleSignOut() {
    if (!hasBackendConfig()) return;
    await getBackendClient().auth.signOut();
    setSignedInEmail(null);
  }

  const heading = signedInEmail
    ? "You're signed in."
    : mode === "signup"
      ? "Save your Founder Narrative."
      : mode === "forgot"
        ? "Recover your password."
        : mode === "reset"
          ? "Set a new password."
          : "Return to your Studio.";

  return (
    <div className="min-h-screen flex flex-col justify-between px-6 py-8 sm:px-12 md:px-20">
      <header className="flex items-center justify-between border-b border-border pb-6">
        <Link href="/" className="flex items-center gap-3">
          <span className="inline-block h-2 w-2 rounded-full bg-accent" />
          <span className="text-xs uppercase tracking-[0.22em] text-foreground">
            SelfStack
          </span>
        </Link>
        <div className="flex items-center gap-4">
          <ThemeToggle compact />
          <Link
            href="/studio?demo=1"
            className="text-xs text-muted hover:text-foreground"
          >
            Explore sample founder →
          </Link>
        </div>
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-16">
        <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
          AWS Amplify Gen 3 · Postgres RLS
        </p>
        <h1 className="font-editorial mt-3 text-3xl font-light text-foreground sm:text-4xl">
          {heading}
        </h1>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Your Foundation, Recognitions, and Drafts are isolated to your account
          via Postgres Row-Level Security.
        </p>

        {checking ? (
          <p className="mt-8 text-xs text-muted">Checking session…</p>
        ) : signedInEmail && mode !== "reset" ? (
          <div className="mt-8 space-y-5 border border-border bg-surface p-6">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">
                Active account
              </p>
              <p className="mt-1 text-sm text-foreground">{signedInEmail}</p>
            </div>
            <div className="flex flex-wrap gap-3">
              <Link
                href="/studio"
                className="border border-foreground bg-foreground px-4 py-2.5 text-xs uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground"
              >
                Open Studio →
              </Link>
              <Link
                href="/onboarding"
                className="border border-border-strong px-4 py-2.5 text-xs uppercase tracking-[0.16em] text-foreground hover:border-foreground"
              >
                Onboarding Wizard
              </Link>
              <button
                type="button"
                onClick={handleSignOut}
                className="px-3 py-2.5 text-xs text-muted hover:text-foreground"
              >
                Sign out
              </button>
            </div>
          </div>
        ) : (
          <form
            onSubmit={handleSubmit}
            className="mt-8 space-y-4 border border-border bg-surface p-6"
          >
            {mode !== "reset" && (
              <div className="flex gap-4 border-b border-border pb-3 text-xs">
                <button
                  type="button"
                  onClick={() => {
                    setMode("signup");
                    setError(null);
                    setNotice(null);
                  }}
                  className={
                    mode === "signup"
                      ? "text-foreground underline underline-offset-8"
                      : "text-muted hover:text-foreground"
                  }
                >
                  Create account
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMode("signin");
                    setError(null);
                    setNotice(null);
                  }}
                  className={
                    mode === "signin" || mode === "forgot"
                      ? "text-foreground underline underline-offset-8"
                      : "text-muted hover:text-foreground"
                  }
                >
                  Sign in
                </button>
              </div>
            )}

            {mode === "signup" && (
              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-muted">
                  Your name
                </label>
                <input
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ada Lovelace"
                  className="mt-1.5 w-full border border-border-strong bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none"
                />
              </div>
            )}

            {mode !== "reset" && (
              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-muted">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="founder@domain.com"
                  className="mt-1.5 w-full border border-border-strong bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none"
                />
              </div>
            )}

            {(mode === "signup" || mode === "signin" || mode === "reset") && (
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-[11px] uppercase tracking-[0.16em] text-muted">
                    {mode === "reset" ? "New password" : "Password"}
                  </label>
                  {mode === "signin" && (
                    <button
                      type="button"
                      onClick={() => {
                        setMode("forgot");
                        setError(null);
                        setNotice(null);
                      }}
                      className="text-[11px] text-accent hover:underline"
                    >
                      Forgot password?
                    </button>
                  )}
                </div>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="At least 8 characters"
                  className="mt-1.5 w-full border border-border-strong bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none"
                />
              </div>
            )}

            {mode === "reset" && (
              <div>
                <label className="block text-[11px] uppercase tracking-[0.16em] text-muted">
                  Confirm new password
                </label>
                <input
                  type="password"
                  required
                  minLength={8}
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Repeat your new password"
                  className="mt-1.5 w-full border border-border-strong bg-background px-3.5 py-2.5 text-xs text-foreground placeholder:text-muted/60 focus:border-accent focus:outline-none"
                />
              </div>
            )}

            {notice && (
              <p className="border border-accent/40 bg-accent/10 px-3 py-2 text-xs text-foreground">
                {notice}
              </p>
            )}

            {error && (
              <p className="border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-400">
                {error}
              </p>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full border border-foreground bg-foreground px-4 py-3 text-xs uppercase tracking-[0.18em] text-background transition-colors hover:bg-transparent hover:text-foreground disabled:opacity-50"
            >
              {loading
                ? "Working…"
                : mode === "signup"
                  ? "Create account & continue →"
                  : mode === "forgot"
                    ? "Send password reset link →"
                    : mode === "reset"
                      ? "Update password →"
                      : "Sign in →"}
            </button>

            {mode === "forgot" && (
              <button
                type="button"
                onClick={() => {
                  setMode("signin");
                  setError(null);
                  setNotice(null);
                }}
                className="w-full text-center text-[11px] text-muted hover:text-foreground"
              >
                ← Back to sign in
              </button>
            )}
          </form>
        )}
      </main>

      <footer className="border-t border-border pt-6 text-[11px] text-muted">
        SelfStack · Owner-only Row-Level Security via AWS Amplify Gen 3
      </footer>
    </div>
  );
}

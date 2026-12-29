"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { getBackendClient, hasBackendConfig } from "@/lib/backend-client";
import {
  loadLocalWorkspace,
  syncFullWorkspaceToCloud,
} from "@/lib/workspace-store";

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
    default:
      return fallback || "Authentication failed. Please try again.";
  }
}

export default function AuthPage() {
  const router = useRouter();
  const [mode, setMode] = useState<"signin" | "signup">("signup");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [checking, setChecking] = useState(true);
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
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
    if (!hasBackendConfig()) {
      setError(
        "Amplify backend is not connected in this local environment. You can still use Onboarding or Sample Mode directly.",
      );
      return;
    }
    setLoading(true);
    try {
      const backend = getBackendClient();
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
        // Sign in immediately after sign up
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

  return (
    <div className="min-h-screen flex flex-col justify-between px-6 py-8 sm:px-12 md:px-20">
      <header className="flex items-center justify-between border-b border-border pb-6">
        <Link href="/" className="flex items-center gap-3">
          <span className="inline-block h-2 w-2 rounded-full bg-accent" />
          <span className="text-xs uppercase tracking-[0.22em] text-foreground">
            SelfStack
          </span>
        </Link>
        <Link
          href="/studio?demo=1"
          className="text-xs text-muted hover:text-foreground"
        >
          Explore sample founder →
        </Link>
      </header>

      <main className="mx-auto my-auto w-full max-w-md py-16">
        <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
          AWS Amplify Gen 3 · Postgres RLS
        </p>
        <h1 className="font-editorial mt-3 text-3xl font-light text-foreground sm:text-4xl">
          {signedInEmail
            ? "You're signed in."
            : mode === "signup"
              ? "Save your Founder Narrative."
              : "Return to your Studio."}
        </h1>
        <p className="mt-3 text-xs leading-relaxed text-muted">
          Your Foundation, Recognitions, and Drafts are isolated to your account
          via Postgres Row-Level Security.
        </p>

        {checking ? (
          <p className="mt-8 text-xs text-muted">Checking session…</p>
        ) : signedInEmail ? (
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
            <div className="flex gap-4 border-b border-border pb-3 text-xs">
              <button
                type="button"
                onClick={() => {
                  setMode("signup");
                  setError(null);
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
                }}
                className={
                  mode === "signin"
                    ? "text-foreground underline underline-offset-8"
                    : "text-muted hover:text-foreground"
                }
              >
                Sign in
              </button>
            </div>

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

            <div>
              <label className="block text-[11px] uppercase tracking-[0.16em] text-muted">
                Password
              </label>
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

            {error && (
              <p className="border border-red-500/40 bg-red-950/30 px-3 py-2 text-xs text-red-300">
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
                  : "Sign in →"}
            </button>
          </form>
        )}
      </main>

      <footer className="border-t border-border pt-6 text-[11px] text-muted">
        SelfStack · Owner-only Row-Level Security via AWS Amplify Gen 3
      </footer>
    </div>
  );
}

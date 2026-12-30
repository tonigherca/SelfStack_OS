"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { Download, RefreshCw, Trash2, CheckCircle2 } from "lucide-react";
import { ThemeToggle } from "@/components/ThemeToggle";
import { exportFoundationMarkdown } from "@/core/export/markdown";
import { getBackendClient, hasBackendConfig } from "@/lib/backend-client";
import {
  clearLocalWorkspace,
  createEmptyWorkspace,
  loadLocalWorkspace,
  saveLocalWorkspace,
  syncFullWorkspaceToCloud,
  type WorkspaceState,
} from "@/lib/workspace-store";

export default function SettingsPage() {
  const router = useRouter();
  const [workspace, setWorkspace] = useState<WorkspaceState>(() =>
    createEmptyWorkspace(),
  );
  const [signedInEmail, setSignedInEmail] = useState<string | null>(null);
  const [syncStatus, setSyncStatus] = useState<string | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const [byokTreg, setByokTreg] = useState("");
  const [byokLooot, setByokLooot] = useState("");
  const [byokGemini, setByokGemini] = useState("");
  const [byokOpenai, setByokOpenai] = useState("");
  const [byokSaved, setByokSaved] = useState(false);

  useEffect(() => {
    const local = loadLocalWorkspace();
    if (local) setWorkspace(local);
    setByokTreg(window.localStorage.getItem("selfstack_byok_treg") ?? "");
    setByokLooot(window.localStorage.getItem("selfstack_byok_looot") ?? "");
    setByokGemini(window.localStorage.getItem("selfstack_byok_gemini") ?? "");
    setByokOpenai(window.localStorage.getItem("selfstack_byok_openai") ?? "");

    if (hasBackendConfig()) {
      void getBackendClient()
        .auth.getSession()
        .then(({ data }) => {
          if (data?.session?.user?.email) {
            setSignedInEmail(data.session.user.email);
          }
        })
        .catch(() => {});
    }
  }, []);

  const totalCostUsd = useMemo(
    () => workspace.usageLogs.reduce((sum, u) => sum + u.estimatedCostUsd, 0),
    [workspace.usageLogs],
  );

  function updateField<K extends keyof WorkspaceState>(
    key: K,
    value: WorkspaceState[K],
  ) {
    setWorkspace((prev) => {
      const next = { ...prev, [key]: value };
      saveLocalWorkspace(next);
      return next;
    });
  }

  async function handleManualCloudSync() {
    setSyncStatus("Syncing to AWS Amplify Postgres…");
    const ok = await syncFullWorkspaceToCloud(workspace);
    setSyncStatus(
      ok
        ? "Synced cleanly to Postgres (RLS protected)."
        : "Sign in first to sync to cloud Postgres.",
    );
  }

  async function handleSignOut() {
    if (!hasBackendConfig()) return;
    await getBackendClient().auth.signOut();
    setSignedInEmail(null);
    setSyncStatus("Signed out.");
  }

  function handleExportMarkdown() {
    const md = exportFoundationMarkdown(workspace);
    const blob = new Blob([md], { type: "text/markdown;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `${(workspace.displayName || "selfstack").toLowerCase().replace(/\s+/g, "-")}-foundation.md`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleExportJson() {
    const blob = new Blob([JSON.stringify(workspace, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `selfstack-workspace-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
  }

  function handleResetLocal() {
    clearLocalWorkspace();
    setWorkspace(createEmptyWorkspace());
    setConfirmReset(false);
    router.push("/onboarding");
  }

  return (
    <div className="min-h-screen flex flex-col justify-between bg-background text-foreground px-6 py-8 sm:px-12 md:px-20">
      <header className="flex items-center justify-between border-b border-border pb-6">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="h-2 w-2 rounded-full bg-accent" />
          <span className="text-xs uppercase tracking-[0.22em]">SelfStack</span>
        </Link>
        <div className="flex items-center gap-4 text-xs text-muted">
          <ThemeToggle />
          <Link href="/onboarding" className="hover:text-foreground">
            Onboarding
          </Link>
          <Link href="/studio" className="text-foreground hover:underline">
            Back to Studio →
          </Link>
        </div>
      </header>

      <main className="mx-auto my-12 w-full max-w-2xl space-y-10">
        <div>
          <p className="text-[11px] uppercase tracking-[0.22em] text-accent">
            Account &amp; Workspace Settings
          </p>
          <h1 className="font-editorial mt-2 text-3xl font-light sm:text-4xl">
            Plumbing, sources, and data ownership.
          </h1>
        </div>

        {/* Account & Cloud Sync */}
        <section className="space-y-4 border border-border bg-surface p-6">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <p className="text-[11px] uppercase tracking-[0.18em] text-muted">
                AWS Amplify Gen 3 Account
              </p>
              <p className="mt-1 text-sm text-foreground">
                {signedInEmail ?? "Not signed in (local browser mode)"}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {signedInEmail ? (
                <>
                  <button
                    type="button"
                    onClick={handleManualCloudSync}
                    className="inline-flex items-center gap-1.5 border border-border-strong px-3 py-2 text-[11px] uppercase tracking-[0.14em] hover:border-accent"
                  >
                    <RefreshCw className="h-3.5 w-3.5" />
                    Sync Cloud
                  </button>
                  <button
                    type="button"
                    onClick={handleSignOut}
                    className="px-3 py-2 text-xs text-muted hover:text-foreground"
                  >
                    Sign out
                  </button>
                </>
              ) : (
                <Link
                  href="/auth"
                  className="border border-foreground bg-foreground px-4 py-2 text-[11px] uppercase tracking-[0.16em] text-background hover:bg-transparent hover:text-foreground"
                >
                  Sign in / Create account →
                </Link>
              )}
            </div>
          </div>
          {syncStatus && (
            <p className="flex items-center gap-1.5 text-xs text-accent">
              <CheckCircle2 className="h-3.5 w-3.5" />
              {syncStatus}
            </p>
          )}
        </section>

        {/* Founder Profile & Signal Sources */}
        <section className="space-y-4 border border-border bg-surface p-6">
          <p className="text-[11px] uppercase tracking-[0.18em] text-accent">
            Founder Profile &amp; Signal Sources
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                Display Name
              </label>
              <input
                type="text"
                value={workspace.displayName}
                onChange={(e) => updateField("displayName", e.target.value)}
                placeholder="Your name"
                className="mt-1.5 w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                GitHub Handle
              </label>
              <input
                type="text"
                value={workspace.githubUsername}
                onChange={(e) => updateField("githubUsername", e.target.value)}
                placeholder="e.g. dhh"
                className="mt-1.5 w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
              />
            </div>
          </div>
          <div>
            <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
              Personal Site / Blog URL
            </label>
            <input
              type="text"
              value={workspace.websiteUrl}
              onChange={(e) => updateField("websiteUrl", e.target.value)}
              placeholder="https://yourdomain.dev"
              className="mt-1.5 w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
            />
          </div>
        </section>

        {/* Optional BYOK Social Data Gateways (treg.to + looot.ai) */}
        <section className="space-y-4 border border-border bg-surface p-6">
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.18em] text-accent">
              Social Data Gateways (treg.to + looot.ai · BYOK)
            </p>
            {byokSaved && (
              <span className="text-[11px] text-accent">Saved locally</span>
            )}
          </div>
          <p className="text-xs leading-relaxed text-muted">
            SelfStack automatically uses server-configured gateways when
            available. Open-source users can also bring their own{" "}
            <strong className="text-foreground">treg.to</strong> (primary) or{" "}
            <strong className="text-foreground">looot.ai</strong> (fallback)
            key here — stored only in your browser.
          </p>
          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                treg.to Token (X-Treg-Token)
              </label>
              <input
                type="password"
                value={byokTreg}
                onChange={(e) => {
                  setByokTreg(e.target.value);
                  window.localStorage.setItem("selfstack_byok_treg", e.target.value);
                  setByokSaved(true);
                  setTimeout(() => setByokSaved(false), 1500);
                }}
                placeholder="Optional BYOK token"
                className="mt-1.5 w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                looot.ai Key (Bearer)
              </label>
              <input
                type="password"
                value={byokLooot}
                onChange={(e) => {
                  setByokLooot(e.target.value);
                  window.localStorage.setItem("selfstack_byok_looot", e.target.value);
                  setByokSaved(true);
                  setTimeout(() => setByokSaved(false), 1500);
                }}
                placeholder="Optional BYOK key"
                className="mt-1.5 w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                Google Gemini Key (Nano Banana Raster Visuals)
              </label>
              <input
                type="password"
                value={byokGemini}
                onChange={(e) => {
                  setByokGemini(e.target.value);
                  window.localStorage.setItem("selfstack_byok_gemini", e.target.value);
                  setByokSaved(true);
                  setTimeout(() => setByokSaved(false), 1500);
                }}
                placeholder="AIza... (optional BYOK)"
                className="mt-1.5 w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
              />
            </div>
            <div>
              <label className="text-[10px] uppercase tracking-[0.16em] text-muted">
                OpenAI API Key (gpt-image-1 Raster Visuals)
              </label>
              <input
                type="password"
                value={byokOpenai}
                onChange={(e) => {
                  setByokOpenai(e.target.value);
                  window.localStorage.setItem("selfstack_byok_openai", e.target.value);
                  setByokSaved(true);
                  setTimeout(() => setByokSaved(false), 1500);
                }}
                placeholder="sk-... (optional BYOK)"
                className="mt-1.5 w-full border border-border-strong bg-background px-3 py-2 text-xs focus:border-accent focus:outline-none"
              />
            </div>
          </div>
        </section>

        {/* Bedrock Telemetry */}
        <section className="space-y-4 border border-border bg-surface p-6">
          <div className="flex items-center justify-between">
            <p className="text-[11px] uppercase tracking-[0.18em] text-accent">
              Amazon Bedrock Usage Telemetry
            </p>
            <span className="text-xs text-foreground">
              Total: ${totalCostUsd.toFixed(5)}
            </span>
          </div>
          {workspace.usageLogs.length === 0 ? (
            <p className="text-xs text-muted">
              No Bedrock API calls logged in this workspace yet.
            </p>
          ) : (
            <div className="max-h-56 space-y-2 overflow-y-auto text-xs">
              {workspace.usageLogs.map((u) => (
                <div
                  key={u.id}
                  className="flex items-center justify-between border border-border bg-background/60 px-3 py-2"
                >
                  <div>
                    <p className="text-foreground">{u.operation}</p>
                    <p className="text-[10px] text-muted">
                      {u.modelId} · {u.inputTokens} in / {u.outputTokens} out
                    </p>
                  </div>
                  <span className="text-accent">
                    ${u.estimatedCostUsd.toFixed(5)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Data Ownership & Reset */}
        <section className="space-y-4 border border-border bg-surface p-6">
          <p className="text-[11px] uppercase tracking-[0.18em] text-muted">
            Data Ownership &amp; Portability
          </p>
          <div className="flex flex-wrap gap-3">
            <button
              type="button"
              onClick={handleExportMarkdown}
              className="inline-flex items-center gap-1.5 border border-border-strong px-4 py-2 text-xs hover:border-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              Export Foundation (.md)
            </button>
            <button
              type="button"
              onClick={handleExportJson}
              className="inline-flex items-center gap-1.5 border border-border-strong px-4 py-2 text-xs hover:border-foreground"
            >
              <Download className="h-3.5 w-3.5" />
              Export Workspace (.json)
            </button>
            {!confirmReset ? (
              <button
                type="button"
                onClick={() => setConfirmReset(true)}
                className="inline-flex items-center gap-1.5 border border-red-500/40 px-4 py-2 text-xs text-red-300 hover:bg-red-950/30"
              >
                <Trash2 className="h-3.5 w-3.5" />
                Reset Local Workspace
              </button>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={handleResetLocal}
                  className="border border-red-400 bg-red-500/20 px-3 py-2 text-xs text-red-200"
                >
                  Confirm reset
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmReset(false)}
                  className="px-2 py-2 text-xs text-muted hover:text-foreground"
                >
                  Cancel
                </button>
              </div>
            )}
          </div>
        </section>
      </main>

      <footer className="border-t border-border pt-6 text-[11px] text-muted">
        SelfStack · Portable data, zero vendor lock-in
      </footer>
    </div>
  );
}

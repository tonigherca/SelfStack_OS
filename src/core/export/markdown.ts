import type { WorkBucket, WorkSeed } from "@/core/domain/types";
import type { WorkspaceState } from "@/lib/workspace-store";

/**
 * Generates an agent-ready Markdown digest for a WorkStack Bucket (ideal for Obsidian
 * or pasting straight into an external agent for synthesis & briefing).
 */
export function exportWorkBucketDigest(
  bucket: WorkBucket,
  seeds: WorkSeed[],
  displayName?: string,
): string {
  const unread = seeds.filter((s) => s.status === "unread");
  const target = unread.length > 0 ? unread : seeds;

  const lines: string[] = [
    `---`,
    `source: selfstack-workstack`,
    `bucket: ${bucket.slug}`,
    `bucket_name: "${bucket.name}"`,
    `exported_at: ${new Date().toISOString()}`,
    `seed_count: ${target.length}`,
    `---`,
    ``,
    `# WorkStack Digest — ${bucket.name}`,
    ``,
    `> **Bucket Intent:** ${bucket.intent || "General work & skill evolution"}`,
    `> **Founder:** ${displayName || "Builder"}`,
    ``,
    `## Agent Briefing Prompt`,
    `Review the ${target.length} seeds below. Group overlapping patterns, extract actionable tools/SOPs aligned with the bucket intent above, and brief me on the top 3 concrete experiments I should run this week.`,
    ``,
    `---`,
    ``,
    ...target.flatMap((s, idx) => [
      `### ${idx + 1}. ${s.title}`,
      `- **Status:** ${s.status}`,
      ...(s.sourceUrl ? [`- **Source:** ${s.sourceUrl}`] : []),
      `- **Key Takeaway:** ${s.takeaway}`,
      `- **Why It Matters Here:** ${s.whyItMatters}`,
      ...(s.rawText ? [``, `> ${s.rawText.replace(/\n/g, "\n> ")}`] : []),
      ``,
    ]),
  ];

  return lines.join("\n");
}

/**
 * Generates a 1-click copyable Agent Skill (works in Antigravity, Claude Code, Cursor, Kiro)
 * that pulls unread WorkStack seeds from SelfStack, briefs the founder in their local workspace,
 * and marks them acknowledged.
 */
export function buildExternalAgentSkill(
  origin: string,
  bucketSlug?: string,
  tokenPlaceholder = "YOUR_SELFSTACK_HANDOFF_TOKEN",
): string {
  const bucketParam = bucketSlug ? `&bucket=${bucketSlug}` : "";
  return `---
name: selfstack-work-brief
description: Pull unread WorkStack seeds from SelfStack, synthesize them into an actionable brief in my workspace, and acknowledge processed seeds.
---

# SelfStack WorkStack Brief

When I ask you to brief me on my SelfStack work seeds${bucketSlug ? ` (bucket: \`${bucketSlug}\`)` : ""}:

1. Fetch unread seeds from SelfStack:
   \`\`\`bash
   curl -s "${origin}/api/handoff/work?status=unread${bucketParam}" \\
     -H "Authorization: Bearer ${tokenPlaceholder}"
   \`\`\`
2. Group the returned seeds by bucket and cross-reference them with my current local workspace projects/notes.
3. Produce a concise, high-signal brief covering:
   - Recurring patterns or tools worth adopting
   - Concrete next experiments for my skills / client offerings
   - Any insight strong enough to graduate back into my public StoryStack
4. Acknowledge the processed seed IDs so they aren't repeated next time:
   \`\`\`bash
   curl -s -X POST "${origin}/api/handoff/work/ack" \\
     -H "Authorization: Bearer ${tokenPlaceholder}" \\
     -H "Content-Type: application/json" \\
     -d '{"seedIds": [<ids>]}'
   \`\`\`
`;
}

/**
 * Generates a clean, portable Markdown export of a founder's SelfStack Brand Foundation
 * and Studio drafts.
 */
export function exportFoundationMarkdown(state: WorkspaceState): string {
  const sk = state.skeleton;
  const activeRecs = state.recognitions.filter((r) => r.status !== "discarded");

  const lines: string[] = [
    `# ${state.displayName || "Founder"} — SelfStack Brand Foundation`,
    ``,
    `> Exported from SelfStack · ${new Date().toISOString().slice(0, 10)}`,
    ``,
    `## Point of View`,
    sk.voiceDraft.povStatement
      ? `> "${sk.voiceDraft.povStatement}"`
      : `_Not yet articulated._`,
    ``,
    `## 3-Word Bio Backbone`,
    sk.voiceDraft.bioBackbone.coreSkill
      ? `**${sk.voiceDraft.bioBackbone.coreSkill}** — **${sk.voiceDraft.bioBackbone.differentiator}** — **${sk.voiceDraft.bioBackbone.impact}**`
      : `_Not yet articulated._`,
    ``,
    `## Plain-Spoken Positioning`,
    sk.voiceDraft.positioningDraft || `_Not yet articulated._`,
    ``,
    `## Capability Signature`,
    sk.proof.capabilitySignature ||
      sk.voiceDraft.capabilitySignature ||
      `_Not yet articulated._`,
    ``,
    `## Direction`,
    `- **12-Month Success:** ${sk.direction.twelveMonthSuccess || "—"}`,
    `- **Objectives:** ${sk.direction.objectives.join(", ") || "—"}`,
    ...sk.direction.audiences
      .filter((a) => a.role || a.painPoint)
      .map(
        (a) =>
          `- **Audience:** ${a.role} (${a.domain}) — stuck on: ${a.painPoint}`,
      ),
    ``,
    `## Identity & Polarity`,
    `- **Character Mirror:** ${sk.identity.characterSentence || "—"}`,
    `- **Rejected Identity:** ${sk.identity.rejectedIdentity || "—"}`,
    `- **Contrarian Belief:** ${sk.identity.contrarianBelief || "—"}`,
    ...(sk.identity.values.length
      ? [
          ``,
          `### Personal Values`,
          ...sk.identity.values.map(
            (v) => `- **${v.label}:** "${v.personalDefinition}"`,
          ),
        ]
      : []),
    ``,
    `## Conductor Recognitions`,
    ...(activeRecs.length
      ? activeRecs.map((r) => `- **[${r.area}]** ${r.statement}`)
      : [`_None yet._`]),
    ``,
    `## Studio Drafts`,
    ...(state.drafts.length
      ? state.drafts.flatMap((d) => [
          `### ${d.title} (${d.status})`,
          ``,
          d.content,
          ``,
          `---`,
          ``,
        ])
      : [`_No drafts yet._`]),
  ];

  return lines.join("\n");
}

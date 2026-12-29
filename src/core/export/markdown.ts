import type { WorkspaceState } from "@/lib/workspace-store";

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

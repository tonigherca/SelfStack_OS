# SelfStack — Founder Narrative Infrastructure

> *Everyone can build now. Almost no one gets chosen.*

**SelfStack** helps solo tech founders build a minimal, credible personal brand — without becoming content creators. Built for the **AWS Amplify Your Ideas** hackathon on **AWS Amplify Gen 3** + **Amazon Bedrock**.

## What It Does

1. **Stage 1 — Observed Signal Extraction (`/onboarding`)**
   Ingests a founder's public GitHub profile/repos, optional personal website, or pasted writing, and runs a strict evidence-only extraction on **Amazon Bedrock** to reconstruct their behavioral positioning, voice profile, expertise map, and pattern tensions.
2. **Stage 2 — 5-Module Shaping Wizard (`/onboarding`)**
   A conversational dark editorial wizard (Direction → Identity [Character Mirror, Rejected Identities, 38-Value 5-Cohort Bank, Contrarian Beliefs] → Reference [3-Distance Admired Voices & Cultural Signals] → Proof [3-Sentence Proof Moments → Capability Signature] → Voice Draft Reveal) paired with a live **Brand Skeleton**.
3. **Stage 3 — 3-Panel Conductor Studio (`/studio`)**
   - **Left Panel:** Prioritized work queue (`Now` signal clusters, `Studio` drafts, read-only `Foundation`, `Published`) + ambient portrait.
   - **Center Panel:** Context-dependent workspace (Signal surface, Draft writing canvas, Read-only Foundation with *discard-over-confirm* Recognitions).
   - **Right Panel:** **The Conductor** — automatically oriented to the open surface (`Discovery` / `Articulation` / `Reflection`), producing Foundation recognitions and passage-level draft refinements.
   - **Voice Drift Detector:** Combines **Amazon Titan Text Embeddings V2** cosine similarity with **Amazon Nova 2 Lite** to catch LinkedIn clichés and performative phrasing before you publish.
   - **Live Multi-Model Switcher & Cost Telemetry:** Benchmark **Amazon Nova Pro** vs **Claude Sonnet 5.5** live and track real per-session Bedrock token costs.

## Architecture (AWS Amplify Gen 3 + Amazon Bedrock)

- **Frontend:** Next.js 16 (App Router) + React 19 + Tailwind CSS v4 + TypeScript
- **Hosting & Backend:** AWS Amplify Gen 3 (`amplify.jsonc`) with managed PostgreSQL, Row-Level Security (RLS) migrations (`migrations/`), and built-in Email & Password Auth
- **AI Layer (Passwordless Bedrock Integration via IAM):**
  - `eu.amazon.nova-2-lite-v1:0` — fast wizard mirrors, value definitions, voice drift diagnosis
  - `eu.amazon.nova-pro-v1:0` — observed identity extraction & reasoning
  - `eu.anthropic.claude-sonnet-5-5` — editorial post drafting & Conductor dialogue
  - `amazon.titan-embed-text-v2:0` — paragraph-level Voice Drift embeddings
- **Portable Domain Core (`src/core/`):** Framework-agnostic types, values bank, extraction prompts, and Bedrock model router.

## Running Locally

### Prerequisites
- Node.js 22.12+
- AWS CLI v2 (with `aws amplifygen3` and `aws login`)
- Docker (for the Amplify Gen 3 local Postgres + Auth stack)

### Setup
```bash
git clone https://github.com/tonigherca/SelfStack_OS.git
cd SelfStack_OS
npm install
```

Start the fullstack local environment (managed Postgres + Auth + Next.js dev server):
```bash
aws amplifygen3 local run
```

Or run the Next.js dev server standalone (Demo / Sample Founder mode works out of the box):
```bash
npm run dev
```

### Deploy to AWS Amplify Gen 3
```bash
aws amplifygen3 create
aws amplifygen3 integration connect bedrock --name bedrock_ai --app selfstack-os --env preview --env production
aws amplifygen3 deploy
```

## License

GNU Affero General Public License v3.0 (AGPL-3.0) — see [LICENSE](./LICENSE).

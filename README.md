# SelfStack — Founder Narrative Infrastructure

> *Everyone can build now. Almost no one gets chosen.*

**SelfStack** is open-source narrative and presence infrastructure for solo technical founders. It turns real work — code, decisions, bookmarks, and lived craft — into a grounded public voice (**StoryStack**) and a structured workflow backlog for your coding agents (**WorkStack**), without turning you into a full-time content creator.

Built on **AWS Amplify Gen 3** + **Amazon Bedrock** for the **AWS Amplify Your Ideas** hackathon.

- **Live Preview:** https://preview-baj2--selfstack-os.amplify.app
- **License:** AGPL-3.0 ([LICENSE](./LICENSE))

---

## Core Architecture

```mermaid
flowchart LR
    U[Solo Founder] -->|1-Trace Input: LinkedIn / X / GitHub / Bluesky / URL / .md| EXT["Stage 1: Signal Extraction"]
    GW["Social Gateway<br/>(treg.to primary -> looot.ai failover)"] --> EXT
    EXT -->|"Amazon Nova Pro<br/>(Passwordless IAM)"| ONB["Stage 2: Calm 12-Beat Onboarding<br/>+ Visual Identity Birth Moment"]
    ONB --> STU["Stage 3: 3-Panel Conductor Studio"]

    subgraph AWS["AWS Amplify Gen 3 (eu-north-1)"]
        STU --> DB["Managed PostgreSQL<br/>(8 tables, Owner-Only RLS)"]
        STU --> AUTH["Amplify Gen 3 Auth<br/>(Email & Password)"]
        STU --> BED["Amazon Bedrock<br/>Nova Pro · Nova 2 Lite · Titan Embeddings V2"]
        BED --> LED["Server-Only Spend Ledger<br/>($3/day circuit breaker + rate limits)"]
    end

    STU -->|StoryStack| PUB["Voice Drift · CBT Unblock · Custom SVG Visuals · Release Queue"]
    STU -->|WorkStack| AGT["Handoff API + SKILL.md<br/>(Pull/Ack + Upstream Ingest)"]
    GW --> RAD["Live Engagement Radar<br/>(LinkedIn · HN · Bluesky · GitHub)"]
    RAD --> STU
```

---

## What It Does

### 1. Calm "Psychotherapist's Chair" Onboarding (`/onboarding`)
- **Single-Trace Signal Extraction:** Paste a **LinkedIn**, **X**, **GitHub**, **Bluesky**, **Reddit**, or **Hacker News** profile, a personal URL, raw writing, or upload a `.md` file. SelfStack reconstructs your behavioral positioning, expertise map, voice profile, and recurring pattern tensions.
- **Anti-Horoscope First Mirror:** Reflects what it observed directly from your trace (*"Does this feel true?"*) before asking a single shaping question.
- **12 Single-Focus Beats + Edge-Revealed Brand Skeleton:** Walks through Direction, Spine (Character Mirror, Rejected Identities, 38-Value 5-Cohort Bank, Contrarian Beliefs), Reference Voices, Proof Moments, Voice Draft Reveal, and **Beat 12: Visual Identity Birth Moment** (customizable `FounderIdentityCard` with portrait treatments, 4 brand moods, and 2× PNG export).

### 2. StoryStack + WorkStack Split (`/studio`)
- **StoryStack (`Now` & Draft Canvas):**
  - **The Conductor:** Context-aware editorial partner with `.md` attachment support and a quiet `Not this thread →` switcher.
  - **Amazon Titan Embeddings V2 + Nova 2 Lite Voice Drift Detector:** Embeds your Voice Anchor and draft paragraphs to flag LinkedIn slop, hollow AI buzzwords, and performative phrasing with 1-click fixes.
  - **Psychological Unblocking Loop (`Why haven't I posted this?`):** CBT/EBT-informed check separating craft gaps from visibility brakes, logging an `identity` recognition to your Foundation.
  - **Figma-Free + Deep Custom Art-Directed Post Visuals:** Switch instantly across 4 crisp vector layouts (`Contrast Split`, `Pull-Quote`, `3-Step Flow`, `Before → After`) OR open **Custom Art Direction** to have Nova Pro propose 3 post-specific visual concepts and compose bespoke, sanitized editorial SVGs with iterative refinement and 2× retina PNG download.
  - **Pre-SelfStack Archive Import:** Import 40+ past posts (`.md`/`.txt`/`.csv` or paste) to anchor your true Voice Baseline.
- **WorkStack (`WorkStack`):**
  - **`+ Seed` Auto-Split (Single, Batch & Browser Bookmarklet):** Every bookmark/link is automatically triaged by Nova 2 Lite into StoryStack (public narrative) or intent-driven **Work Buckets** (e.g., *Video & Motion AI*, *Distribution*, *Architecture*).
  - **Bidirectional Agent Handoff API + Copyable `SKILL.md`:** Connect external coding/research agents via scoped SHA-256 hashed tokens (`GET /api/handoff/work`, `POST /api/handoff/work/ack`, `POST /api/seeds/ingest`, plus optional HTTPS webhooks).

### 3. Cadence, Release Queue & Engagement Radar
- **Presence Rhythm:** Platform-calibrated weekly targets (`LinkedIn`, `X / Bluesky`, `Substack / Blog`, `GitHub / HN`) balancing **Publish + Sharp Comments + Peer Connections**, with a live Runway indicator (`Xw`), `.ics` calendar export, optional release webhook, and Post-Publish Resonance Check.
- **Zero-Doomscroll Engagement Radar:** Scans live public discussions and peer builders across **LinkedIn** (via `treg.to` → `looot.ai` failover), **Hacker News**, **Bluesky**, and **GitHub**, scored against your Foundation with 60-second substantive reply angles.

### 4. Editorial Design & Security
- **Warm Paper Editorial Light Mode + Dark Obsidian Mode:** Defaults to warm alabaster (`#FAF8F5`) with Fraunces serif typography and a live 1-click **Paper / Obsidian** toggle across every page.
- **Database-Backed Cost & Abuse Guardrails:** Server-only `ai_spend_ledger` table enforces a configurable global daily Bedrock budget (`DAILY_BEDROCK_BUDGET_USD`, default `$3/day`) plus persistent per-hashed-IP and per-user sliding-window rate limits.

---

## Amazon Bedrock Models & Measured Unit Costs (`eu-north-1`)

All AI calls use **passwordless IAM credentials** via AWS Amplify Gen 3's Bedrock integration (`bedrock_ai`) — zero static AWS keys in code or env files.

| Model ID | Role in SelfStack | Typical Cost / Call |
| :--- | :--- | :--- |
| `eu.amazon.nova-pro-v1:0` | Signal extraction, Conductor drafting, Custom SVG Art Direction, Archive analysis | ~$0.0015 – $0.0030 |
| `eu.amazon.nova-2-lite-v1:0` | Wizard mirrors, Seed triage, Voice Drift diagnosis, Engagement Radar curation | ~$0.0001 – $0.0004 |
| `amazon.titan-embed-text-v2:0` | Paragraph-level cosine similarity for Voice Drift Detection | ~$0.00005 |

A full founder onboarding + 3 drafted posts + custom visual + radar scan costs **under $0.02 total**.

---

## Running Locally

### Prerequisites
- Node.js 22.12+
- AWS CLI v2 with `aws amplifygen3` (`aws login`)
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

Or run Next.js standalone (Demo / Sample Founder mode works out of the box):
```bash
npm run dev
```

### Optional: Live LinkedIn & X Gateway Secrets (BYOK or Amplify Secrets)
SelfStack works out of the box with GitHub, Bluesky, Reddit, Hacker News, personal URLs, and `.md` files. To enable live LinkedIn/X profile extraction and live LinkedIn Engagement Radar, either paste your keys in `/settings` (BYOK) or store them as encrypted Amplify Gen 3 secrets:
```bash
aws amplifygen3 var set TREG_API_TOKEN --secret --env preview
aws amplifygen3 var set LOOOT_API_KEY --secret --env preview
```

### Deploy to AWS Amplify Gen 3
```bash
aws amplifygen3 create
aws amplifygen3 integration connect bedrock --name bedrock_ai --app selfstack-os --env preview --env production
aws amplifygen3 deploy -e preview
```

---

## License

GNU Affero General Public License v3.0 (AGPL-3.0) — see [LICENSE](./LICENSE).

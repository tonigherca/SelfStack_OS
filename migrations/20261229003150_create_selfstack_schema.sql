-- Create SelfStack core tables with strict owner-only Row Level Security

-- 1. Founder Profiles (Observed Identity + 5-Module Brand Skeleton + Voice Embedding)
create table public.founder_profiles (
  id                   bigint generated always as identity primary key,
  owner_id             text not null default auth.uid() references auth."user"(id) on delete cascade,
  display_name         text not null default '',
  github_username      text not null default '',
  website_url          text not null default '',
  pasted_writing       text not null default '',
  observed_identity    jsonb,
  skeleton             jsonb,
  voice_embedding      jsonb,
  wizard_step          text not null default 'extract',
  onboarding_completed boolean not null default false,
  created_at           timestamptz not null default now(),
  updated_at           timestamptz not null default now(),
  constraint founder_profiles_owner_unique unique (owner_id)
);

create index founder_profiles_owner_idx on public.founder_profiles (owner_id);
alter table public.founder_profiles enable row level security;

create policy "founder_profiles_select_own" on public.founder_profiles for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "founder_profiles_insert_own" on public.founder_profiles for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "founder_profiles_update_own" on public.founder_profiles for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "founder_profiles_delete_own" on public.founder_profiles for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.founder_profiles to authenticated;

-- 2. Conductor Recognitions (Discard-over-Confirm writes to read-only Foundation)
create table public.recognitions (
  id             bigint generated always as identity primary key,
  owner_id       text not null default auth.uid() references auth."user"(id) on delete cascade,
  area           text not null check (area in ('trajectory', 'identity', 'capability')),
  statement      text not null,
  status         text not null default 'provisional' check (status in ('provisional', 'discarded')),
  source_context text not null default '',
  created_at     timestamptz not null default now()
);

create index recognitions_owner_idx on public.recognitions (owner_id);
alter table public.recognitions enable row level security;

create policy "recognitions_select_own" on public.recognitions for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "recognitions_insert_own" on public.recognitions for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "recognitions_update_own" on public.recognitions for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "recognitions_delete_own" on public.recognitions for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.recognitions to authenticated;

-- 3. Studio Drafts (Signature POV Post, Posts, LinkedIn About)
create table public.studio_drafts (
  id              bigint generated always as identity primary key,
  owner_id        text not null default auth.uid() references auth."user"(id) on delete cascade,
  title           text not null,
  kind            text not null default 'post' check (kind in ('signature_pov', 'post', 'linkedin_about')),
  content         text not null default '',
  status          text not null default 'in_progress' check (status in ('in_progress', 'stalled', 'published')),
  pillar          text not null default '',
  voice_drift     jsonb,
  version_history jsonb not null default '[]'::jsonb,
  created_at      timestamptz not null default now(),
  updated_at      timestamptz not null default now()
);

create index studio_drafts_owner_idx on public.studio_drafts (owner_id);
alter table public.studio_drafts enable row level security;

create policy "studio_drafts_select_own" on public.studio_drafts for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "studio_drafts_insert_own" on public.studio_drafts for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "studio_drafts_update_own" on public.studio_drafts for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "studio_drafts_delete_own" on public.studio_drafts for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.studio_drafts to authenticated;

-- 4. Bedrock AI Usage & Cost Telemetry
create table public.ai_usage_logs (
  id                 bigint generated always as identity primary key,
  owner_id           text not null default auth.uid() references auth."user"(id) on delete cascade,
  model_id           text not null,
  tier               text not null,
  operation          text not null,
  input_tokens       integer not null default 0,
  output_tokens      integer not null default 0,
  estimated_cost_usd numeric(10, 6) not null default 0,
  created_at         timestamptz not null default now()
);

create index ai_usage_logs_owner_idx on public.ai_usage_logs (owner_id);
alter table public.ai_usage_logs enable row level security;

create policy "ai_usage_logs_select_own" on public.ai_usage_logs for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "ai_usage_logs_insert_own" on public.ai_usage_logs for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "ai_usage_logs_delete_own" on public.ai_usage_logs for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, delete on public.ai_usage_logs to authenticated;

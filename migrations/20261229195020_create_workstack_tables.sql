-- WorkStack Buckets, Work Seeds, and External Agent Handoff Tokens (owner-only RLS)

-- 1. Work Buckets (intent-driven off-SelfStack tracks, e.g. "AI Video & Motion")
create table public.work_buckets (
  id          bigint generated always as identity primary key,
  owner_id    text not null default auth.uid() references auth."user"(id) on delete cascade,
  slug        text not null,
  name        text not null,
  intent      text not null default '',
  webhook_url text not null default '',
  created_at  timestamptz not null default now(),
  constraint work_buckets_owner_slug_unique unique (owner_id, slug)
);

create index work_buckets_owner_idx on public.work_buckets (owner_id);
alter table public.work_buckets enable row level security;

create policy "work_buckets_select_own" on public.work_buckets for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "work_buckets_insert_own" on public.work_buckets for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "work_buckets_update_own" on public.work_buckets for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "work_buckets_delete_own" on public.work_buckets for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.work_buckets to authenticated;

-- 2. Work Seeds (routed out of Seedfeed into WorkStack Buckets for external agents)
create table public.work_seeds (
  id             bigint generated always as identity primary key,
  owner_id       text not null default auth.uid() references auth."user"(id) on delete cascade,
  bucket_slug    text not null,
  title          text not null,
  source_url     text not null default '',
  raw_text       text not null default '',
  takeaway       text not null default '',
  why_it_matters text not null default '',
  status         text not null default 'unread' check (status in ('unread', 'briefed', 'graduated', 'archived')),
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create index work_seeds_owner_bucket_idx on public.work_seeds (owner_id, bucket_slug, status);
alter table public.work_seeds enable row level security;

create policy "work_seeds_select_own" on public.work_seeds for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "work_seeds_insert_own" on public.work_seeds for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "work_seeds_update_own" on public.work_seeds for update
  to authenticated using ((select auth.uid()) = owner_id)
  with check ((select auth.uid()) = owner_id);
create policy "work_seeds_delete_own" on public.work_seeds for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, update, delete on public.work_seeds to authenticated;

-- 3. External Agent Handoff Tokens (SHA-256 hash stored only; never plaintext)
create table public.handoff_tokens (
  id           bigint generated always as identity primary key,
  owner_id     text not null default auth.uid() references auth."user"(id) on delete cascade,
  token_hash   text not null unique,
  token_prefix text not null,
  label        text not null default 'Default Agent',
  last_used_at timestamptz,
  created_at   timestamptz not null default now()
);

create index handoff_tokens_owner_idx on public.handoff_tokens (owner_id);
alter table public.handoff_tokens enable row level security;

create policy "handoff_tokens_select_own" on public.handoff_tokens for select
  to authenticated using ((select auth.uid()) = owner_id);
create policy "handoff_tokens_insert_own" on public.handoff_tokens for insert
  to authenticated with check ((select auth.uid()) = owner_id);
create policy "handoff_tokens_delete_own" on public.handoff_tokens for delete
  to authenticated using ((select auth.uid()) = owner_id);

grant select, insert, delete on public.handoff_tokens to authenticated;

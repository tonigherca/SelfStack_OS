-- Add Release Queue fields to studio_drafts and Presence Rhythm config to founder_profiles

alter table public.studio_drafts
  drop constraint if exists studio_drafts_status_check;

alter table public.studio_drafts
  add constraint studio_drafts_status_check
  check (status in ('in_progress', 'stalled', 'queued', 'published'));

alter table public.studio_drafts
  add column if not exists scheduled_for timestamptz,
  add column if not exists published_url text not null default '',
  add column if not exists resonance_note text not null default '';

alter table public.founder_profiles
  add column if not exists presence_rhythm jsonb;

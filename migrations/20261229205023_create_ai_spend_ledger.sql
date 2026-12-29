-- Server-only Bedrock spend & persistent rate-limit ledger.
-- Intentionally grants NO access to anon or authenticated roles;
-- accessed strictly via server-side SigV4 service_role.

create table public.ai_spend_ledger (
  id                 bigint generated always as identity primary key,
  rate_key           text not null,
  owner_id           text,
  route_kind         text not null,
  model_id           text not null,
  input_tokens       integer not null default 0,
  output_tokens      integer not null default 0,
  estimated_cost_usd numeric(10, 6) not null default 0,
  created_at         timestamptz not null default now()
);

create index ai_spend_ledger_created_idx on public.ai_spend_ledger (created_at desc);
create index ai_spend_ledger_rate_key_idx on public.ai_spend_ledger (rate_key, created_at desc);

alter table public.ai_spend_ledger enable row level security;
-- No policies and no grants for anon/authenticated: strictly server service_role only.

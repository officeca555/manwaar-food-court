-- Run this once in Supabase → SQL Editor → New query → Run
create table if not exists public.docs (
  path        text primary key,          -- e.g. tickets/abc123
  col         text not null,             -- tickets, settings, tbl, live
  id          text not null,
  data        jsonb not null,
  updated_at  timestamptz not null default now()
);
create index if not exists docs_col_idx on public.docs (col);

alter table public.docs enable row level security;
drop policy if exists "read all"   on public.docs;
drop policy if exists "insert all" on public.docs;
drop policy if exists "update all" on public.docs;
drop policy if exists "delete all" on public.docs;
create policy "read all"   on public.docs for select using (true);
create policy "insert all" on public.docs for insert with check (true);
create policy "update all" on public.docs for update using (true) with check (true);
create policy "delete all" on public.docs for delete using (true);

alter table public.docs replica identity full;
do $$ begin
  alter publication supabase_realtime add table public.docs;
exception when duplicate_object then null; end $$;

-- Optional: clear table-presence rows older than 1 day (run anytime)
-- delete from public.docs where col in ('tbl','live') and updated_at < now() - interval '1 day';

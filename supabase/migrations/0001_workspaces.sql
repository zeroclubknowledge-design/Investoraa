-- Investoraa: accounts, per-business workspaces and data-room files.
-- Run once in Supabase → SQL Editor. Safe to re-run.

-- One row per business. `data` holds that business's workspace (profile, smartlists,
-- saved searches, pipeline, tasks, decks, data-room file records, notifications).
create table if not exists public.workspaces (
  id          text primary key,
  owner_id    uuid not null default auth.uid() references auth.users (id) on delete cascade,
  position    integer not null default 0,
  data        jsonb not null,
  created_at  timestamptz not null default now(),
  updated_at  timestamptz not null default now()
);

create index if not exists workspaces_owner_idx on public.workspaces (owner_id, position);

create or replace function public.touch_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin new.updated_at = now(); return new; end $$;

drop trigger if exists workspaces_touch on public.workspaces;
create trigger workspaces_touch before update on public.workspaces
  for each row execute function public.touch_updated_at();

-- Only the owner can see or change their businesses.
alter table public.workspaces enable row level security;

drop policy if exists "owner reads"   on public.workspaces;
drop policy if exists "owner inserts" on public.workspaces;
drop policy if exists "owner updates" on public.workspaces;
drop policy if exists "owner deletes" on public.workspaces;
create policy "owner reads"   on public.workspaces for select to authenticated using (owner_id = (select auth.uid()));
create policy "owner inserts" on public.workspaces for insert to authenticated with check (owner_id = (select auth.uid()));
create policy "owner updates" on public.workspaces for update to authenticated using (owner_id = (select auth.uid())) with check (owner_id = (select auth.uid()));
create policy "owner deletes" on public.workspaces for delete to authenticated using (owner_id = (select auth.uid()));

-- Data-room files: private bucket, 25 MB per file, stored under <user id>/<file id>.
insert into storage.buckets (id, name, public, file_size_limit)
values ('data-room', 'data-room', false, 26214400)
on conflict (id) do update set public = false, file_size_limit = 26214400;

drop policy if exists "data-room owner reads"   on storage.objects;
drop policy if exists "data-room owner uploads" on storage.objects;
drop policy if exists "data-room owner updates" on storage.objects;
drop policy if exists "data-room owner deletes" on storage.objects;
create policy "data-room owner reads"   on storage.objects for select to authenticated
  using (bucket_id = 'data-room' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "data-room owner uploads" on storage.objects for insert to authenticated
  with check (bucket_id = 'data-room' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "data-room owner updates" on storage.objects for update to authenticated
  using (bucket_id = 'data-room' and (storage.foldername(name))[1] = (select auth.uid())::text);
create policy "data-room owner deletes" on storage.objects for delete to authenticated
  using (bucket_id = 'data-room' and (storage.foldername(name))[1] = (select auth.uid())::text);

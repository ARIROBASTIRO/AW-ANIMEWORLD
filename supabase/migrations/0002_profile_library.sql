-- ANIME WORLD — profile & personal library expansion
-- Run in Supabase SQL Editor. Safe to re-run.

-- Profile: banner + public/private visibility
alter table public.profiles add column if not exists banner_url text;
alter table public.profiles add column if not exists is_public boolean not null default true;

-- Library (favorites table): dropped status, personal note, manual progress
alter table public.favorites drop constraint if exists favorites_status_check;
alter table public.favorites add constraint favorites_status_check
  check (status in ('reading','completed','planned','paused','favorite','dropped'));
alter table public.favorites add column if not exists note text not null default '';
alter table public.favorites add column if not exists manual_chapter int;
alter table public.favorites add column if not exists added_at timestamptz not null default now();

-- Collections: optional description
alter table public.reading_lists add column if not exists description text not null default '';

create index if not exists favorites_user_status_idx on public.favorites(user_id, status);
create index if not exists reading_history_user_idx on public.reading_history(user_id, created_at desc);

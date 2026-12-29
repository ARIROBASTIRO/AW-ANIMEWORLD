-- ============================================================================
-- ANIME WORLD (AW) — initial schema
-- Run in Supabase SQL Editor, or via `supabase db push`.
-- Safe to re-run: uses IF NOT EXISTS / ON CONFLICT where practical.
-- ============================================================================

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------- profiles
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text unique not null,
  display_name text not null default '',
  avatar_url text,
  avatar_hue int not null default 272,
  bio text not null default '',
  role text not null default 'user' check (role in ('owner','admin','moderator','user')),
  favorite_genres text[] not null default '{}',
  suspended boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.user_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  language text not null default 'fa' check (language in ('fa','en')),
  accent text not null default '#a855f7',
  reader_mode text not null default 'vertical',
  reader_direction text not null default 'rtl',
  reader_background text not null default 'dark',
  auto_next_chapter boolean not null default true,
  chapter_alerts boolean not null default true,
  updated_at timestamptz not null default now()
);

-- ------------------------------------------------------------- permissions
create table if not exists public.admin_permissions (
  user_id uuid not null references public.profiles(id) on delete cascade,
  permission text not null,
  granted_by uuid references public.profiles(id),
  created_at timestamptz not null default now(),
  primary key (user_id, permission)
);

-- Role helper used by RLS policies. SECURITY DEFINER so policies can read
-- profiles without recursion.
create or replace function public.current_role()
returns text language sql stable security definer set search_path = public as $$
  select coalesce((select role from public.profiles where id = auth.uid()), 'anon');
$$;

create or replace function public.is_staff()
returns boolean language sql stable as $$
  select public.current_role() in ('owner','admin','moderator');
$$;

create or replace function public.is_owner()
returns boolean language sql stable as $$
  select public.current_role() = 'owner';
$$;

-- ------------------------------------------------------------------ comics
create table if not exists public.comics (
  id uuid primary key default gen_random_uuid(),
  slug text unique not null,
  title text not null,
  title_fa text not null default '',
  description text not null default '',
  description_fa text not null default '',
  type text not null check (type in ('manhwa','manga','manhua')),
  status text not null default 'ongoing' check (status in ('ongoing','completed','hiatus')),
  author text not null default '',
  artist text not null default '',
  tags text[] not null default '{}',
  alt_titles text[] not null default '{}',
  release_year int,
  language text not null default '',
  hue int not null default 272,
  cover_url text,
  banner_url text,
  rating numeric(2,1) not null default 0,
  rating_count int not null default 0,
  views bigint not null default 0,
  featured boolean not null default false,
  editors_pick boolean not null default false,
  published boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists comics_type_idx on public.comics(type);
create index if not exists comics_status_idx on public.comics(status);
create index if not exists comics_updated_idx on public.comics(updated_at desc);
create index if not exists comics_views_idx on public.comics(views desc);

create table if not exists public.genres (
  id uuid primary key default gen_random_uuid(),
  name text unique not null,
  name_fa text not null default ''
);
create table if not exists public.comic_genres (
  comic_id uuid not null references public.comics(id) on delete cascade,
  genre_id uuid not null references public.genres(id) on delete cascade,
  primary key (comic_id, genre_id)
);
create table if not exists public.tags (
  id uuid primary key default gen_random_uuid(),
  name text unique not null
);
create table if not exists public.comic_tags (
  comic_id uuid not null references public.comics(id) on delete cascade,
  tag_id uuid not null references public.tags(id) on delete cascade,
  primary key (comic_id, tag_id)
);

insert into public.genres (name, name_fa) values
  ('Action','اکشن'),('Adventure','ماجراجویی'),('Fantasy','فانتزی'),('Romance','عاشقانه'),
  ('Comedy','کمدی'),('Drama','درام'),('Mystery','معمایی'),('Horror','ترسناک'),
  ('Thriller','هیجانی'),('Psychological','روان‌شناختی'),('Sci-Fi','علمی‌تخیلی'),
  ('Supernatural','ماورایی'),('Martial Arts','رزمی'),('Historical','تاریخی'),
  ('Slice of Life','زندگی روزمره'),('Sports','ورزشی')
on conflict (name) do nothing;

-- ---------------------------------------------------------------- chapters
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  comic_id uuid not null references public.comics(id) on delete cascade,
  number numeric not null,
  title text not null default '',
  published boolean not null default false,
  views bigint not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (comic_id, number)
);
create index if not exists chapters_comic_idx on public.chapters(comic_id, number);

create table if not exists public.chapter_pages (
  id uuid primary key default gen_random_uuid(),
  chapter_id uuid not null references public.chapters(id) on delete cascade,
  image_url text not null,
  storage_path text,
  sort_order int not null default 0,
  created_at timestamptz not null default now()
);
create index if not exists chapter_pages_chapter_idx on public.chapter_pages(chapter_id, sort_order);

-- ------------------------------------------------------------ user content
create table if not exists public.reading_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  comic_id uuid not null references public.comics(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  page int not null default 0,
  percent int not null default 0 check (percent between 0 and 100),
  updated_at timestamptz not null default now(),
  primary key (user_id, comic_id)
);
create table if not exists public.reading_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  comic_id uuid not null references public.comics(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete set null,
  created_at timestamptz not null default now()
);
create table if not exists public.favorites (
  user_id uuid not null references public.profiles(id) on delete cascade,
  comic_id uuid not null references public.comics(id) on delete cascade,
  status text not null default 'reading'
    check (status in ('reading','completed','planned','paused','favorite')),
  updated_at timestamptz not null default now(),
  primary key (user_id, comic_id)
);
create table if not exists public.follows (
  user_id uuid not null references public.profiles(id) on delete cascade,
  comic_id uuid not null references public.comics(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (user_id, comic_id)
);
create table if not exists public.reading_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null,
  is_public boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.reading_list_items (
  list_id uuid not null references public.reading_lists(id) on delete cascade,
  comic_id uuid not null references public.comics(id) on delete cascade,
  sort_order int not null default 0,
  primary key (list_id, comic_id)
);

-- ------------------------------------------------------------------ social
create table if not exists public.reviews (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  comic_id uuid not null references public.comics(id) on delete cascade,
  rating int not null check (rating between 1 and 5),
  body text not null default '',
  created_at timestamptz not null default now(),
  unique (user_id, comic_id)
);
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  comic_id uuid references public.comics(id) on delete cascade,
  parent_id uuid references public.comments(id) on delete cascade,
  body text not null,
  spoiler boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.comment_reactions (
  comment_id uuid not null references public.comments(id) on delete cascade,
  user_id uuid not null references public.profiles(id) on delete cascade,
  reaction text not null default 'like',
  primary key (comment_id, user_id, reaction)
);
create table if not exists public.notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  kind text not null default 'system',
  title text not null,
  body text not null default '',
  link text not null default '',
  read boolean not null default false,
  created_at timestamptz not null default now()
);
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  user_id uuid references public.profiles(id) on delete set null,
  target text not null,
  reason text not null default '',
  status text not null default 'open' check (status in ('open','resolved')),
  created_at timestamptz not null default now()
);

-- ---------------------------------------------------------------- platform
create table if not exists public.homepage_sections (
  key text primary key,
  title_en text not null,
  title_fa text not null,
  enabled boolean not null default true,
  sort_order int not null default 0
);
insert into public.homepage_sections (key, title_en, title_fa, sort_order) values
  ('continue','Continue Reading','ادامه‌ی خواندن',1),
  ('trending','Trending This Week','داغ‌های این هفته',2),
  ('popular','Most Popular','محبوب‌ترین‌ها',3),
  ('latest','Recently Updated','تازه به‌روزشده‌ها',4),
  ('new','New Arrivals','تازه‌واردها',5),
  ('editors','Editor''s Picks','انتخاب سردبیر',6),
  ('completed','Completed Series','سری‌های کامل‌شده',7),
  ('gems','Hidden Gems','گوهرهای پنهان',8)
on conflict (key) do nothing;

create table if not exists public.homepage_featured (
  comic_id uuid primary key references public.comics(id) on delete cascade,
  sort_order int not null default 0
);
create table if not exists public.announcements (
  id uuid primary key default gen_random_uuid(),
  body text not null,
  active boolean not null default true,
  created_at timestamptz not null default now()
);
create table if not exists public.platform_settings (
  key text primary key,
  value jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);
insert into public.platform_settings (key, value) values
  ('site', '{"name":"ANIME WORLD","slogan":"ENTER YOUR NEXT WORLD","registration_open":true,"maintenance":false}'::jsonb)
on conflict (key) do nothing;

create table if not exists public.admin_activity_logs (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles(id) on delete set null,
  action text not null,
  target text not null default '',
  created_at timestamptz not null default now()
);
create table if not exists public.upload_jobs (
  id uuid primary key default gen_random_uuid(),
  uploader_id uuid references public.profiles(id) on delete set null,
  comic_id uuid references public.comics(id) on delete set null,
  chapter_id uuid references public.chapters(id) on delete set null,
  status text not null default 'pending',
  total_files int not null default 0,
  created_at timestamptz not null default now()
);

-- ------------------------------------------------------- auth -> profile
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = public as $$
begin
  insert into public.profiles (id, username, display_name)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'username', split_part(new.email, '@', 1)),
    coalesce(new.raw_user_meta_data->>'display_name', split_part(new.email, '@', 1))
  )
  on conflict (id) do nothing;
  return new;
end;
$$;
drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ============================================================================
-- Row Level Security
-- ============================================================================
alter table public.profiles enable row level security;
alter table public.user_preferences enable row level security;
alter table public.admin_permissions enable row level security;
alter table public.comics enable row level security;
alter table public.genres enable row level security;
alter table public.comic_genres enable row level security;
alter table public.tags enable row level security;
alter table public.comic_tags enable row level security;
alter table public.chapters enable row level security;
alter table public.chapter_pages enable row level security;
alter table public.reading_progress enable row level security;
alter table public.reading_history enable row level security;
alter table public.favorites enable row level security;
alter table public.follows enable row level security;
alter table public.reading_lists enable row level security;
alter table public.reading_list_items enable row level security;
alter table public.reviews enable row level security;
alter table public.comments enable row level security;
alter table public.comment_reactions enable row level security;
alter table public.notifications enable row level security;
alter table public.reports enable row level security;
alter table public.homepage_sections enable row level security;
alter table public.homepage_featured enable row level security;
alter table public.announcements enable row level security;
alter table public.platform_settings enable row level security;
alter table public.admin_activity_logs enable row level security;
alter table public.upload_jobs enable row level security;

-- profiles: public read (usernames/avatars), own update without role change
-- (role changes are owner-only via the second policy).
drop policy if exists profiles_read on public.profiles;
create policy profiles_read on public.profiles for select using (true);
drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update
  using (id = auth.uid())
  with check (id = auth.uid() and role = public.current_role());
drop policy if exists profiles_owner_all on public.profiles;
create policy profiles_owner_all on public.profiles for all
  using (public.is_owner()) with check (public.is_owner());

drop policy if exists prefs_own on public.user_preferences;
create policy prefs_own on public.user_preferences for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists admin_perms_owner on public.admin_permissions;
create policy admin_perms_owner on public.admin_permissions for all
  using (public.is_owner()) with check (public.is_owner());
drop policy if exists admin_perms_read_own on public.admin_permissions;
create policy admin_perms_read_own on public.admin_permissions for select
  using (user_id = auth.uid());

-- catalog: public reads published; staff writes.
drop policy if exists comics_read on public.comics;
create policy comics_read on public.comics for select
  using (published or public.is_staff());
drop policy if exists comics_staff_write on public.comics;
create policy comics_staff_write on public.comics for all
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists genres_read on public.genres;
create policy genres_read on public.genres for select using (true);
drop policy if exists genres_staff on public.genres;
create policy genres_staff on public.genres for all
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists comic_genres_read on public.comic_genres;
create policy comic_genres_read on public.comic_genres for select using (true);
drop policy if exists comic_genres_staff on public.comic_genres;
create policy comic_genres_staff on public.comic_genres for all
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists tags_read on public.tags;
create policy tags_read on public.tags for select using (true);
drop policy if exists tags_staff on public.tags;
create policy tags_staff on public.tags for all
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists comic_tags_read on public.comic_tags;
create policy comic_tags_read on public.comic_tags for select using (true);
drop policy if exists comic_tags_staff on public.comic_tags;
create policy comic_tags_staff on public.comic_tags for all
  using (public.is_staff()) with check (public.is_staff());

drop policy if exists chapters_read on public.chapters;
create policy chapters_read on public.chapters for select
  using (published or public.is_staff());
drop policy if exists chapters_staff on public.chapters;
create policy chapters_staff on public.chapters for all
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists pages_read on public.chapter_pages;
create policy pages_read on public.chapter_pages for select using (true);
drop policy if exists pages_staff on public.chapter_pages;
create policy pages_staff on public.chapter_pages for all
  using (public.is_staff()) with check (public.is_staff());

-- own-row tables
drop policy if exists progress_own on public.reading_progress;
create policy progress_own on public.reading_progress for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists history_own on public.reading_history;
create policy history_own on public.reading_history for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists favorites_own on public.favorites;
create policy favorites_own on public.favorites for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists follows_own on public.follows;
create policy follows_own on public.follows for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists notifications_own on public.notifications;
create policy notifications_own on public.notifications for all
  using (user_id = auth.uid() or public.is_staff())
  with check (user_id = auth.uid() or public.is_staff());

drop policy if exists lists_read on public.reading_lists;
create policy lists_read on public.reading_lists for select
  using (is_public or user_id = auth.uid());
drop policy if exists lists_own on public.reading_lists;
create policy lists_own on public.reading_lists for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
drop policy if exists list_items_read on public.reading_list_items;
create policy list_items_read on public.reading_list_items for select using (true);
drop policy if exists list_items_own on public.reading_list_items;
create policy list_items_own on public.reading_list_items for all
  using (exists (select 1 from public.reading_lists l
                 where l.id = list_id and l.user_id = auth.uid()))
  with check (exists (select 1 from public.reading_lists l
                      where l.id = list_id and l.user_id = auth.uid()));

-- social: public read, authenticated write own, staff moderation
drop policy if exists reviews_read on public.reviews;
create policy reviews_read on public.reviews for select using (true);
drop policy if exists reviews_own on public.reviews;
create policy reviews_own on public.reviews for all
  using (user_id = auth.uid() or public.is_staff())
  with check (user_id = auth.uid() or public.is_staff());
drop policy if exists comments_read on public.comments;
create policy comments_read on public.comments for select using (true);
drop policy if exists comments_own on public.comments;
create policy comments_own on public.comments for all
  using (user_id = auth.uid() or public.is_staff())
  with check (user_id = auth.uid() or public.is_staff());
drop policy if exists reactions_read on public.comment_reactions;
create policy reactions_read on public.comment_reactions for select using (true);
drop policy if exists reactions_own on public.comment_reactions;
create policy reactions_own on public.comment_reactions for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());

drop policy if exists reports_insert on public.reports;
create policy reports_insert on public.reports for insert
  with check (auth.uid() is not null);
drop policy if exists reports_staff on public.reports;
create policy reports_staff on public.reports for all
  using (public.is_staff()) with check (public.is_staff());

-- platform: public read, owner write
drop policy if exists sections_read on public.homepage_sections;
create policy sections_read on public.homepage_sections for select using (true);
drop policy if exists sections_owner on public.homepage_sections;
create policy sections_owner on public.homepage_sections for all
  using (public.is_owner()) with check (public.is_owner());
drop policy if exists featured_read on public.homepage_featured;
create policy featured_read on public.homepage_featured for select using (true);
drop policy if exists featured_owner on public.homepage_featured;
create policy featured_owner on public.homepage_featured for all
  using (public.is_owner()) with check (public.is_owner());
drop policy if exists announcements_read on public.announcements;
create policy announcements_read on public.announcements for select using (active);
drop policy if exists announcements_owner on public.announcements;
create policy announcements_owner on public.announcements for all
  using (public.is_owner()) with check (public.is_owner());
drop policy if exists settings_read on public.platform_settings;
create policy settings_read on public.platform_settings for select using (true);
drop policy if exists settings_owner on public.platform_settings;
create policy settings_owner on public.platform_settings for all
  using (public.is_owner()) with check (public.is_owner());
drop policy if exists logs_staff on public.admin_activity_logs;
create policy logs_staff on public.admin_activity_logs for all
  using (public.is_staff()) with check (public.is_staff());
drop policy if exists uploads_staff on public.upload_jobs;
create policy uploads_staff on public.upload_jobs for all
  using (public.is_staff()) with check (public.is_staff());

-- ============================================================================
-- Storage buckets (run once; also creatable in Dashboard -> Storage)
--   covers : public read, staff write  (comic covers/banners)
--   pages  : public read, staff write  (chapter page images)
-- Suggested object layout:
--   covers/{comic_id}/cover.webp
--   pages/{comic_id}/{chapter_id}/001.webp ...
-- ============================================================================
insert into storage.buckets (id, name, public)
values ('covers', 'covers', true), ('pages', 'pages', true)
on conflict (id) do nothing;

drop policy if exists aw_storage_read on storage.objects;
create policy aw_storage_read on storage.objects for select
  using (bucket_id in ('covers','pages'));
drop policy if exists aw_storage_staff_write on storage.objects;
create policy aw_storage_staff_write on storage.objects for all
  using (bucket_id in ('covers','pages') and public.is_staff())
  with check (bucket_id in ('covers','pages') and public.is_staff());

-- ============================================================================
-- OWNER BOOTSTRAP (do this once, manually, after registering your account):
--   update public.profiles set role = 'owner'
--   where email is null and username = 'YOUR_USERNAME';
-- or by user id from Authentication -> Users:
--   update public.profiles set role = 'owner' where id = 'YOUR-USER-UUID';
-- ============================================================================

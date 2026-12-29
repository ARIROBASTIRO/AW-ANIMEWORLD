# ANIME WORLD — Architecture

## Stack
- **Frontend:** Vite + React 18 + TypeScript, react-router-dom (SPA),
  Tailwind CSS (directive palette as design tokens), framer-motion,
  lucide-react icons, Vazirmatn font (CDN, system fallback).
- **Backend:** Supabase — Postgres, Auth, Storage, Row Level Security.
- **Hosting:** any static host for `dist/`; Supabase is the only backend.

## Two modes, one store
`src/lib/store.tsx` exposes a single typed store (`Db` in `src/lib/types.ts`)
to every page, so UI code never branches on the backend:

- **Demo mode** (no `VITE_SUPABASE_URL`/`VITE_SUPABASE_ANON_KEY`, or
  `VITE_DEMO_MODE=true`): state seeds from `src/data/seed.ts` (12 fictional
  series) and persists to `localStorage` (`aw-db-v1`). Full CRUD, clearly
  labeled in the footer; demo role switcher lives in Settings.
- **Supabase mode:** on load, the catalog (comics, chapters, chapter_pages,
  comic_genres) is fetched and mapped into the same `Db` shape; the session
  and profile role come from Supabase Auth + `profiles`. Reading progress
  upserts to `reading_progress`; admin comic/chapter writes and owner role
  changes write through to Postgres. Remaining user-content writes are
  tracked in the README checklist.

## Data model
Tables mirror the directive: `profiles`, `user_preferences`,
`admin_permissions`, `comics`, `genres`/`comic_genres`, `tags`/`comic_tags`,
`chapters`, `chapter_pages`, `reading_progress`, `reading_history`,
`favorites` (library statuses), `follows`, `reading_lists`(+items),
`reviews`, `comments`, `comment_reactions`, `notifications`, `reports`,
`homepage_sections`, `homepage_featured`, `announcements`,
`platform_settings`, `admin_activity_logs`, `upload_jobs`.
See `supabase/migrations/0001_init.sql`.

## Security
- RLS enabled on every table. Public reads only published catalog + public
  social content; users touch only their own rows; staff
  (owner/admin/moderator) write catalog and moderate; only the owner manages
  roles, permissions, homepage and platform settings.
- `current_role()` is a `SECURITY DEFINER` helper so policies don't recurse.
- Profile self-update policy forbids changing your own role.
- Only the anon key ships in the frontend; `service_role` never does.
- Storage buckets `covers` and `pages` are public-read, staff-write.
  Object layout: `covers/{comic_id}/cover.webp`,
  `pages/{comic_id}/{chapter_id}/001.webp`.

## Reader
Vertical scroll (manhwa/manhua) and page-by-page (manga) with RTL/LTR,
keyboard + swipe, zoom, fullscreen, fit modes, backgrounds, page spacing,
auto-next chapter, and persisted progress (page + percent) with resume.
Demo chapter pages are generated SVG panels (`awpage://hue/chapter/page`)
rendered by `PageArt`; uploaded pages are real images.

## i18n
`src/lib/i18n.tsx`: fa (default, RTL) / en (LTR) dictionary, persisted in
`localStorage`, sets `document.dir/lang`. Comic titles/descriptions carry
both languages; genres have Persian names.

## PWA / SEO
Manifest + SVG icon + service worker caching only the static shell (never
API/auth/page content). Meta/OpenGraph in `index.html`, `robots.txt`
disallows private areas. Per-comic OG/sitemap need prerendering (checklist).

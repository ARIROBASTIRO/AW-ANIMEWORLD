# ANIME WORLD — AW

### ENTER YOUR NEXT WORLD.
*Discover. Read. Explore. Repeat.*

A premium Manhwa, Manga & Manhua platform: cinematic discovery, a real
reading engine, personal libraries, community, and Owner/Admin dashboards —
Persian (RTL) + English (LTR), dark futuristic purple design, powered by
React + TypeScript + Tailwind + Supabase.

The official AW mascot artwork (provided by the owner) is the primary brand
identity in navigation, auth, community, empty/loading states. It is embedded
as a base64 data-URI module (`src/assets/awLogo.ts`, resized 1254→512px WebP
for size; artwork unchanged) because this repository is pushed as text files.

---

## Quick start

```bash
npm install
npm run dev        # http://localhost:5173
npm run build      # typecheck + production build -> dist/
```

**No configuration needed to try it.** Without Supabase keys the app runs in
**demo mode**: a seeded catalog of 12 fictional series (generated gradient
covers + generated chapter pages, no copyrighted content) stored in
`localStorage`, with full local CRUD. The footer labels demo mode, and
Settings has a demo-only role switcher (owner / admin / user) plus a
reset-demo-data button. Demo accounts are passwordless via that switcher, or
register a local account (password stored only as a SHA-256 hash in
localStorage — demo only, never use real passwords there).

## Connect Supabase (real backend)

Project URL (already in `.env.example`):
`https://aoyzicxvctavsowmioag.supabase.co`

1. **Create the schema** — Supabase Dashboard → SQL Editor → paste and run
   [`supabase/migrations/0001_init.sql`](supabase/migrations/0001_init.sql).
   It creates all tables, RLS policies, the auth→profile trigger, genre seed,
   homepage sections, and the `covers` / `pages` storage buckets.
2. **Get the anon key** — Dashboard → Project Settings → API → `anon public`.
   (Safe in the browser; Row Level Security protects the data. Never expose
   the `service_role` key.)
3. **Configure env** — copy `.env.example` to `.env.local` and fill:
   ```env
   VITE_SUPABASE_URL=https://aoyzicxvctavsowmioag.supabase.co
   VITE_SUPABASE_ANON_KEY=<your anon public key>
   ```
   On Vercel/Netlify/Cloudflare Pages set the same two variables in the
   hosting dashboard. Restart/redeploy after changing them.
4. **Become Owner** — register your account in the app, then in SQL Editor:
   ```sql
   update public.profiles set role = 'owner' where username = 'YOUR_USERNAME';
   ```
5. **Add content** — log in as Owner/Admin → `/admin` → create a comic,
   upload chapter page images (drag & drop, auto numeric ordering, reorder,
   draft/publish). Followers get a new-chapter notification.

When keys are present, demo mode turns off automatically
(`VITE_DEMO_MODE=true` forces demo for previews). Auth, catalog reads,
reading-progress sync, comic/chapter writes and role changes go to Supabase;
see the checklist for what still needs live verification.

## Deploy

The frontend is a static SPA — deploy `dist/` anywhere static
(Vercel, Netlify, Cloudflare Pages, GitHub Pages with SPA fallback).
Supabase provides Auth/Postgres/Storage; nothing server-side runs on the
static host. Build command: `npm run build`, output: `dist`.
For SPA routing on refresh, add a rewrite of all paths to `/index.html`
(Vercel/Netlify do this automatically for Vite; GitHub Pages needs a
404.html copy of index.html).

## Routes

`/` home · `/explore` search+filters · `/manhwa` `/manga` `/manhua` ·
`/latest` · `/trending` · `/genres` · `/comic/:slug` ·
`/read/:comicSlug/:chapterId` · `/library` · `/history` · `/notifications` ·
`/profile/:username` · `/settings` · `/community` · `/auth` ·
`/admin` · `/owner` · Ctrl+K search overlay everywhere.

## Implementation checklist

### Done (working, tested by production build)
- [x] Design system (directive palette), glassmorphism, Vazirmatn, fa RTL / en LTR toggle persisted
- [x] Official AW artwork in nav, auth, community, about, loading/empty states
- [x] Home: hero carousel (featured), configurable sections, continue reading
- [x] Explore: live search, type/status/genre filters, sorting, grid/list, pagination, URL persistence
- [x] Comic details: metadata, rating, library status, follow, share, report, chapter list (asc/desc + search), related titles
- [x] Reader: vertical + page-by-page, RTL/LTR, keyboard/swipe, zoom, fullscreen, fit width/height, background, page spacing, auto-next, progress bar, resume, mark completed, report chapter
- [x] Accounts: register/login/logout/password-reset (Supabase Auth or local demo), profiles, favorite genres, reading stats from real history
- [x] Library statuses, follows, custom reading lists (public/private), history, notifications (new-chapter alerts to followers, comment replies), mark-all-read
- [x] Reviews with star ratings, comments + replies + likes + spoiler hiding, community discussions
- [x] Admin: comic CRUD, publish/draft, featured/editor's pick, chapter upload (multi-image drag & drop, numeric sort, reorder, preview, draft/publish), report moderation
- [x] Owner: real stats, top-comics chart, homepage section order/toggles, user role management + suspend, announcement, registration/maintenance switches
- [x] Role gating in UI (owner/admin/moderator/user) + RLS policies server-side
- [x] Supabase schema migration: all directive tables, indexes, RLS, storage buckets + policies, genre/section seeds, owner bootstrap instructions
- [x] PWA manifest + service worker (app shell only), SEO/OpenGraph meta, robots.txt
- [x] GitHub Actions CI (install → typecheck → build)
- [x] Demo catalog: 12 fictional series, 162 chapters, generated covers/pages, offline-readable

### Pending / needs live Supabase to verify or finish
- [ ] Verify end-to-end against the live Supabase project (auth email flow, RLS, storage uploads) once the anon key is provided
- [ ] Chapter page images upload to Supabase Storage buckets (currently admin uploads store data URLs locally / `image_url` in DB; switch to bucket upload + public URL)
- [ ] Sync library/follows/reviews/comments/notifications writes to Supabase (reads + progress + catalog writes are wired; user-content writes currently persist locally)
- [ ] Google sign-in (enable provider in Supabase Auth, then add button)
- [ ] ZIP chapter upload extraction
- [ ] Scheduled chapter publication, homepage featured picker UI (flag exists on comic form)
- [ ] Admin permission matrix UI (table + RLS exist; role-level gating is enforced)
- [ ] Sitemap generation, per-comic OG tags (needs SSR/prerender)
- [ ] Light mode (dark is the brand default; accent colors + larger text exist)

## Project structure

```
src/
  assets/awLogo.ts      official artwork (base64 data URI)
  components/           layout (nav/search/footer), ui (cards, cover, logo)
  data/seed.ts          demo catalog (fictional)
  lib/                  types, i18n, store (demo + Supabase), supabase client
  pages/                Home, Explore, ComicDetail, Reader, user, admin
supabase/migrations/    0001_init.sql — full schema + RLS + storage
docs/architecture.md    architecture notes
.github/workflows/      CI
```

Only publish content you have the rights to distribute. Reports from the
comic/reader pages land in the Admin moderation queue for takedown review.

<!-- deploy trigger: env vars configured -->

import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { seedDb } from '../data/seed';
import { isSupabaseConfigured, supabase } from './supabase';
import {
  chapterUnitFromTitle, uid, type Chapter, type Comic, type Db, type LibraryStatus, type ReaderPrefs,
  type Role, type User,
} from './types';

const DB_KEY = 'aw-db-v1';
const SESSION_KEY = 'aw-session-v1';
const PREFS_KEY = 'aw-reader-prefs-v1';
const USERDATA_KEY = 'aw-userdata-v1';

export const defaultPrefs: ReaderPrefs = {
  mode: 'vertical', direction: 'rtl', fit: 'width', background: 'dark',
  pageSpacing: 0, autoNext: true, showProgress: true,
};

async function hashPassword(pw: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('aw:' + pw));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function loadDb(): Db {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) return { ...seedDb(), ...JSON.parse(raw) } as Db;
  } catch { /* corrupted storage -> reseed */ }
  return seedDb();
}

interface Store {
  db: Db;
  demo: boolean;
  loading: boolean;
  user: User | null;
  prefs: ReaderPrefs;
  setPrefs: (p: Partial<ReaderPrefs>) => void;
  update: (fn: (db: Db) => Db) => void;
  // auth
  login: (email: string, password: string) => Promise<string | null>;
  register: (username: string, displayName: string, email: string, password: string) => Promise<string | null>;
  logout: () => Promise<void>;
  deleteProfile: () => Promise<boolean>;
  resetPassword: (email: string) => Promise<void>;
  demoLoginAs: (role: Role) => void;
  // helpers
  comicBySlug: (slug: string) => Comic | undefined;
  chaptersOf: (comicId: string) => Chapter[];
  latestChapter: (comicId: string) => Chapter | undefined;
  userById: (id: string) => User | undefined;
  toggleLibrary: (comicId: string, status?: LibraryStatus) => void;
  setLibraryStatus: (comicId: string, status: LibraryStatus, meta?: { note?: string; manualChapter?: number }) => void;
  removeFromLibrary: (comicId: string) => void;
  saveProfile: (patch: Partial<Pick<User, 'displayName' | 'bio' | 'avatarUrl' | 'bannerUrl' | 'isPublic' | 'favoriteGenres'>>) => Promise<void>;
  toggleFollow: (comicId: string) => void;
  saveProgress: (comicId: string, chapterId: string, page: number, percent: number) => void;
  notify: (userId: string, kind: 'chapter' | 'reply' | 'system' | 'announcement', title: string, body: string, link: string) => void;
  resetDemo: () => void;
}

const Ctx = createContext<Store | null>(null);
export const useStore = () => {
  const s = useContext(Ctx);
  if (!s) throw new Error('useStore outside provider');
  return s;
};

export function StoreProvider({ children }: { children: ReactNode }) {
  const demo = !isSupabaseConfigured;
  const [db, setDb] = useState<Db>(() =>
    demo ? loadDb() : { ...seedDb(), comics: [], chapters: [], users: [], comments: [],
      ...(() => { try { return JSON.parse(localStorage.getItem(USERDATA_KEY) || '{}'); } catch { return {}; } })() });
  const [loading, setLoading] = useState(!demo);
  const [sessionUserId, setSessionUserId] = useState<string | null>(
    () => (demo ? localStorage.getItem(SESSION_KEY) : null),
  );
  const [prefs, setPrefsState] = useState<ReaderPrefs>(() => {
    try { return { ...defaultPrefs, ...JSON.parse(localStorage.getItem(PREFS_KEY) || '{}') }; }
    catch { return defaultPrefs; }
  });
  const dbRef = useRef(db);
  dbRef.current = db;

  const update = useCallback((fn: (db: Db) => Db) => {
    setDb((prev) => {
      const next = fn(prev);
      try {
        if (demo) localStorage.setItem(DB_KEY, JSON.stringify(next));
        else localStorage.setItem(USERDATA_KEY, JSON.stringify({
          library: next.library, follows: next.follows, progress: next.progress,
          history: next.history, lists: next.lists, reviews: next.reviews,
        }));
      } catch { /* quota */ }
      return next;
    });
  }, [demo]);

  const setPrefs = useCallback((p: Partial<ReaderPrefs>) => {
    setPrefsState((prev) => {
      const next = { ...prev, ...p };
      localStorage.setItem(PREFS_KEY, JSON.stringify(next));
      return next;
    });
  }, []);

  // ---- Supabase mode: load catalog + session + profile ----
  useEffect(() => {
    if (demo || !supabase) return;
    let cancelled = false;
    (async () => {
      try {
        const [comicsRes, chaptersRes, pagesRes, genresRes] = await Promise.all([
          supabase.from('comics').select('*').eq('published', true).order('updated_at', { ascending: false }),
          supabase.from('chapters').select('*').eq('published', true).order('number'),
          supabase.from('chapter_pages').select('*').order('sort_order'),
          supabase.from('comic_genres').select('comic_id, genres(name)'),
        ]);
        if (cancelled) return;
        const genreMap = new Map<string, string[]>();
        for (const row of (genresRes.data || []) as any[]) {
          const arr = genreMap.get(row.comic_id) || [];
          if (row.genres?.name) arr.push(row.genres.name);
          genreMap.set(row.comic_id, arr);
        }
        const pageMap = new Map<string, { id: string; url: string }[]>();
        for (const p of (pagesRes.data || []) as any[]) {
          const arr = pageMap.get(p.chapter_id) || [];
          arr.push({ id: p.id, url: p.image_url });
          pageMap.set(p.chapter_id, arr);
        }
        const comics: Comic[] = ((comicsRes.data || []) as any[]).map((c) => ({
          id: c.id, slug: c.slug, title: c.title, titleFa: c.title_fa || c.title,
          altTitles: c.alt_titles || [], description: c.description || '',
          descriptionFa: c.description_fa || c.description || '',
          type: c.type, status: c.status, author: c.author || '', artist: c.artist || '',
          genres: genreMap.get(c.id) || [], tags: c.tags || [], year: c.release_year || 0,
          language: c.language || '', hue: c.hue ?? 272, coverUrl: c.cover_url || '',
          bannerUrl: c.banner_url || '', rating: Number(c.rating || 0),
          ratingCount: c.rating_count || 0, views: c.views || 0,
          featured: !!c.featured, editorsPick: !!c.editors_pick, published: !!c.published,
          createdAt: c.created_at, updatedAt: c.updated_at,
        }));
        const chapters: Chapter[] = ((chaptersRes.data || []) as any[]).map((ch) => ({
          id: ch.id, comicId: ch.comic_id, unit: chapterUnitFromTitle(ch.title),
          number: Number(ch.number), title: ch.title || '',
          pages: pageMap.get(ch.id) || [], published: !!ch.published,
          views: ch.views || 0, createdAt: ch.created_at,
        }));
        setDb((prev) => ({ ...prev, comics, chapters }));
      } catch (e) {
        console.error('Supabase catalog load failed', e);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    const applySession = async (userId: string | null, email?: string) => {
      if (!userId || !supabase) { setSessionUserId(null); return; }
      const { data } = await supabase.from('profiles').select('*').eq('id', userId).single();
      if (cancelled) return;
      const profile: User = {
        id: userId,
        username: data?.username || (email || 'user').split('@')[0],
        displayName: data?.display_name || data?.username || 'Reader',
        email: email || '',
        avatarHue: data?.avatar_hue ?? 272,
        avatarUrl: data?.avatar_url || '',
        bannerUrl: data?.banner_url || '',
        isPublic: data?.is_public !== false,
        bio: data?.bio || '',
        role: (data?.role as Role) || 'user',
        favoriteGenres: data?.favorite_genres || [],
        suspended: !!data?.suspended,
        createdAt: data?.created_at || new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, users: [profile, ...prev.users.filter((u) => u.id !== userId)] }));
      setSessionUserId(userId);
      // Load own library/progress/history/follows/lists + public profiles.
      try {
        const [fav, prog, hist, fol, lists, items, profiles] = await Promise.all([
          supabase.from('favorites').select('*').eq('user_id', userId),
          supabase.from('reading_progress').select('*').eq('user_id', userId),
          supabase.from('reading_history').select('*').eq('user_id', userId).order('created_at', { ascending: false }).limit(200),
          supabase.from('follows').select('*').eq('user_id', userId),
          supabase.from('reading_lists').select('*').eq('user_id', userId),
          supabase.from('reading_list_items').select('*'),
          supabase.from('profiles').select('*').limit(200),
        ]);
        if (cancelled) return;
        setDb((prev) => {
          const others = ((profiles.data || []) as any[])
            .filter((x) => x.id !== userId)
            .map((x): User => ({
              id: x.id, username: x.username, displayName: x.display_name || x.username,
              email: '', avatarHue: x.avatar_hue ?? 272, avatarUrl: x.avatar_url || '',
              bannerUrl: x.banner_url || '', isPublic: x.is_public !== false,
              bio: x.bio || '', role: (x.role as Role) || 'user',
              favoriteGenres: x.favorite_genres || [], suspended: !!x.suspended,
              createdAt: x.created_at || new Date().toISOString(),
            }));
          const itemMap = new Map<string, string[]>();
          for (const it of (items.data || []) as any[]) {
            const arr = itemMap.get(it.list_id) || []; arr.push(it.comic_id); itemMap.set(it.list_id, arr);
          }
          const remoteLib = ((fav.data || []) as any[]).map((r) => ({
            userId, comicId: r.comic_id, status: r.status as LibraryStatus,
            updatedAt: r.updated_at, addedAt: r.added_at || r.updated_at,
            note: r.note || '', manualChapter: r.manual_chapter ?? undefined,
          }));
          const localOnly = prev.library.filter((e) => e.userId === userId
            && !remoteLib.some((r) => r.comicId === e.comicId));
          return {
            ...prev,
            users: [profile, ...others],
            library: [...prev.library.filter((e) => e.userId !== userId), ...remoteLib, ...localOnly],
            progress: prog.data?.length ? [
              ...prev.progress.filter((x) => x.userId !== userId),
              ...((prog.data || []) as any[]).map((r) => ({
                userId, comicId: r.comic_id, chapterId: r.chapter_id || '',
                page: r.page || 0, percent: r.percent || 0, updatedAt: r.updated_at,
              })),
            ] : prev.progress,
            history: hist.data?.length ? [
              ...prev.history.filter((x) => x.userId !== userId),
              ...((hist.data || []) as any[]).map((r) => ({
                id: r.id, userId, comicId: r.comic_id, chapterId: r.chapter_id || '', at: r.created_at,
              })),
            ] : prev.history,
            follows: fol.data?.length ? [
              ...prev.follows.filter((x) => x.userId !== userId),
              ...((fol.data || []) as any[]).map((r) => ({ userId, comicId: r.comic_id })),
            ] : prev.follows,
            lists: lists.data?.length ? [
              ...prev.lists.filter((x) => x.userId !== userId),
              ...((lists.data || []) as any[]).map((r) => ({
                id: r.id, userId, name: r.name, description: r.description || '',
                isPublic: !!r.is_public, comicIds: itemMap.get(r.id) || [], createdAt: r.created_at,
              })),
            ] : prev.lists,
          };
        });
      } catch (e) { console.error('Supabase user data load failed', e); }
    };
    supabase.auth.getSession().then(({ data }) =>
      applySession(data.session?.user.id || null, data.session?.user.email));
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) =>
      applySession(session?.user.id || null, session?.user.email));
    return () => { cancelled = true; sub.subscription.unsubscribe(); };
  }, [demo]);

  const user = useMemo(
    () => db.users.find((u) => u.id === sessionUserId && !u.suspended) || null,
    [db.users, sessionUserId],
  );

  const login = useCallback(async (email: string, password: string): Promise<string | null> => {
    if (!demo && supabase) {
      const { error } = await supabase.auth.signInWithPassword({ email, password });
      return error ? error.message : null;
    }
    const hash = await hashPassword(password);
    const found = dbRef.current.users.find(
      (u) => u.email.toLowerCase() === email.toLowerCase() && u.passwordHash === hash,
    );
    if (!found) return 'Invalid email or password.';
    if (found.suspended) return 'This account is suspended.';
    setSessionUserId(found.id);
    localStorage.setItem(SESSION_KEY, found.id);
    return null;
  }, [demo]);

  const register = useCallback(async (
    username: string, displayName: string, email: string, password: string,
  ): Promise<string | null> => {
    if (!dbRef.current.registrationOpen) return 'Registration is currently closed.';
    if (!demo && supabase) {
      const { data, error } = await supabase.auth.signUp({
        email, password,
        options: {
          data: { username, display_name: displayName },
          emailRedirectTo: `${window.location.origin}/auth`,
        },
      });
      if (error) return error.message;
      // No session yet = email confirmation is required before login.
      return data.session ? null : 'CONFIRM_EMAIL';
    }
    if (dbRef.current.users.some((u) => u.username.toLowerCase() === username.toLowerCase()))
      return 'Username is already taken.';
    if (dbRef.current.users.some((u) => u.email.toLowerCase() === email.toLowerCase()))
      return 'Email is already registered.';
    const newUser: User = {
      id: uid(), username, displayName: displayName || username, email,
      passwordHash: await hashPassword(password),
      avatarHue: Math.floor(Math.random() * 360), bio: '', role: 'user',
      favoriteGenres: [], suspended: false, createdAt: new Date().toISOString(),
    };
    update((d) => ({ ...d, users: [...d.users, newUser] }));
    setSessionUserId(newUser.id);
    localStorage.setItem(SESSION_KEY, newUser.id);
    return null;
  }, [demo, update]);

  const logout = useCallback(async () => {
    if (!demo && supabase) await supabase.auth.signOut();
    setSessionUserId(null);
    localStorage.removeItem(SESSION_KEY);
  }, [demo]);

  const deleteProfile = useCallback(async (): Promise<boolean> => {
    const me = dbRef.current.users.find((u) => u.id === sessionUserId);
    if (!me) return false;
    if (!demo && supabase) {
      const { error } = await supabase.from('profiles').delete().eq('id', me.id);
      if (error) return false; // needs migration 0003 policy
      await supabase.auth.signOut();
    }
    update((d) => ({
      ...d,
      users: d.users.filter((u) => u.id !== me.id),
      library: d.library.filter((e) => e.userId !== me.id),
      follows: d.follows.filter((f) => f.userId !== me.id),
      progress: d.progress.filter((x) => x.userId !== me.id),
      history: d.history.filter((x) => x.userId !== me.id),
      lists: d.lists.filter((l) => l.userId !== me.id),
      notifications: d.notifications.filter((n) => n.userId !== me.id),
    }));
    setSessionUserId(null);
    localStorage.removeItem(SESSION_KEY);
    return true;
  }, [demo, sessionUserId, update]);

  const resetPassword = useCallback(async (email: string) => {
    if (!demo && supabase) await supabase.auth.resetPasswordForEmail(email);
    // Demo mode: simulated, nothing is sent anywhere.
  }, [demo]);

  const demoLoginAs = useCallback((role: Role) => {
    if (!demo) return;
    const target = dbRef.current.users.find((u) => u.role === role) || dbRef.current.users[0];
    if (!target) return;
    setSessionUserId(target.id);
    localStorage.setItem(SESSION_KEY, target.id);
  }, [demo]);

  const comicBySlug = useCallback((slug: string) => db.comics.find((c) => c.slug === slug), [db.comics]);
  const chaptersOf = useCallback(
    (comicId: string) => db.chapters.filter((c) => c.comicId === comicId && c.published)
      .sort((a, b) => a.number - b.number || (a.unit === b.unit ? 0 : a.unit === 'season' ? -1 : 1)),
    [db.chapters],
  );
  const latestChapter = useCallback((comicId: string) => {
    const list = chaptersOf(comicId);
    return list[list.length - 1];
  }, [chaptersOf]);
  const userById = useCallback((id: string) => db.users.find((u) => u.id === id), [db.users]);

  const notify = useCallback((userId: string, kind: 'chapter' | 'reply' | 'system' | 'announcement',
    title: string, body: string, link: string) => {
    update((d) => ({
      ...d,
      notifications: [{ id: uid(), userId, kind, title, body, link, read: false, createdAt: new Date().toISOString() }, ...d.notifications],
    }));
  }, [update]);

  const writeLibraryRemote = useCallback(async (
    comicId: string, status: LibraryStatus, meta?: { note?: string; manualChapter?: number },
  ) => {
    if (demo || !supabase || !user) return;
    const base = { user_id: user.id, comic_id: comicId, status, updated_at: new Date().toISOString() };
    const full = { ...base, note: meta?.note ?? null, manual_chapter: meta?.manualChapter ?? null };
    const { error } = await supabase.from('favorites').upsert(full);
    if (error) await supabase.from('favorites').upsert(base); // pre-migration fallback
  }, [demo, user]);

  const setLibraryStatus = useCallback((
    comicId: string, status: LibraryStatus, meta?: { note?: string; manualChapter?: number },
  ) => {
    if (!user) return;
    const now = new Date().toISOString();
    update((d) => {
      const existing = d.library.find((e) => e.userId === user.id && e.comicId === comicId);
      const entry = {
        userId: user.id, comicId, status, updatedAt: now,
        addedAt: existing?.addedAt || now,
        note: meta?.note ?? existing?.note ?? '',
        manualChapter: meta?.manualChapter ?? existing?.manualChapter,
      };
      return { ...d, library: existing
        ? d.library.map((e) => (e === existing ? entry : e))
        : [...d.library, entry] };
    });
    void writeLibraryRemote(comicId, status, meta);
  }, [user, update, writeLibraryRemote]);

  const removeFromLibrary = useCallback((comicId: string) => {
    if (!user) return;
    update((d) => ({ ...d, library: d.library.filter((e) => !(e.userId === user.id && e.comicId === comicId)) }));
    if (!demo && supabase)
      void supabase.from('favorites').delete().eq('user_id', user.id).eq('comic_id', comicId);
  }, [user, update, demo]);

  const toggleLibrary = useCallback((comicId: string, status: LibraryStatus = 'reading') => {
    if (!user) return;
    const existing = dbRef.current.library.find((e) => e.userId === user.id && e.comicId === comicId);
    if (existing && existing.status === status) removeFromLibrary(comicId);
    else setLibraryStatus(comicId, status);
  }, [user, setLibraryStatus, removeFromLibrary]);

  const saveProfile = useCallback(async (
    patch: Partial<Pick<User, 'displayName' | 'bio' | 'avatarUrl' | 'bannerUrl' | 'isPublic' | 'favoriteGenres'>>,
  ) => {
    if (!user) return;
    update((d) => ({ ...d, users: d.users.map((u) => (u.id === user.id ? { ...u, ...patch } : u)) }));
    if (demo || !supabase) return;
    const row: Record<string, unknown> = {};
    if (patch.displayName !== undefined) row.display_name = patch.displayName;
    if (patch.bio !== undefined) row.bio = patch.bio;
    if (patch.avatarUrl !== undefined) row.avatar_url = patch.avatarUrl || null;
    if (patch.favoriteGenres !== undefined) row.favorite_genres = patch.favoriteGenres;
    if (Object.keys(row).length)
      await supabase.from('profiles').update(row).eq('id', user.id);
    const extra: Record<string, unknown> = {};
    if (patch.bannerUrl !== undefined) extra.banner_url = patch.bannerUrl || null;
    if (patch.isPublic !== undefined) extra.is_public = patch.isPublic;
    if (Object.keys(extra).length)
      await supabase.from('profiles').update(extra).eq('id', user.id); // needs migration 0002; local fallback kept
  }, [user, update, demo]);

  const toggleFollow = useCallback((comicId: string) => {
    if (!user) return;
    update((d) => d.follows.some((f) => f.userId === user.id && f.comicId === comicId)
      ? { ...d, follows: d.follows.filter((f) => !(f.userId === user.id && f.comicId === comicId)) }
      : { ...d, follows: [...d.follows, { userId: user.id, comicId }] });
    if (!demo && supabase) {
      const exists = dbRef.current.follows.some((f) => f.userId === user.id && f.comicId === comicId);
      if (exists) void supabase.from('follows').delete().eq('user_id', user.id).eq('comic_id', comicId);
      else void supabase.from('follows').upsert({ user_id: user.id, comic_id: comicId });
    }
  }, [user, update, demo]);

  const saveProgress = useCallback((comicId: string, chapterId: string, page: number, percent: number) => {
    if (!user) return;
    update((d) => {
      const rest = d.progress.filter((p) => !(p.userId === user.id && p.comicId === comicId));
      const history = d.history.some((h) => h.userId === user.id && h.chapterId === chapterId)
        ? d.history
        : [{ id: uid(), userId: user.id, comicId, chapterId, at: new Date().toISOString() }, ...d.history];
      return {
        ...d, history,
        progress: [...rest, { userId: user.id, comicId, chapterId, page, percent, updatedAt: new Date().toISOString() }],
      };
    });
    if (!demo && supabase) {
      const alreadyInHistory = dbRef.current.history.some((h) => h.userId === user.id && h.chapterId === chapterId);
      void supabase.from('reading_progress').upsert({
        user_id: user.id, comic_id: comicId, chapter_id: chapterId, page, percent,
        updated_at: new Date().toISOString(),
      });
      if (!alreadyInHistory) {
        void supabase.from('reading_history').insert({
          user_id: user.id, comic_id: comicId, chapter_id: chapterId,
        });
      }
    }
  }, [user, update, demo]);

  const resetDemo = useCallback(() => {
    localStorage.removeItem(DB_KEY);
    localStorage.removeItem(SESSION_KEY);
    setDb(seedDb());
    setSessionUserId(null);
  }, []);

  const value: Store = {
    db, demo, loading, user, prefs, setPrefs, update,
    login, register, logout, deleteProfile, resetPassword, demoLoginAs,
    comicBySlug, chaptersOf, latestChapter, userById,
    toggleLibrary, setLibraryStatus, removeFromLibrary, saveProfile, toggleFollow, saveProgress, notify, resetDemo,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

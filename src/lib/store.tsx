import {
  createContext, useCallback, useContext, useEffect, useMemo, useRef, useState,
  type ReactNode,
} from 'react';
import { seedDb } from '../data/seed';
import { isSupabaseConfigured, supabase } from './supabase';
import {
  uid, type Chapter, type Comic, type Db, type LibraryStatus, type ReaderPrefs,
  type Role, type User,
} from './types';

const DB_KEY = 'aw-db-v1';
const SESSION_KEY = 'aw-session-v1';
const PREFS_KEY = 'aw-reader-prefs-v1';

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
  resetPassword: (email: string) => Promise<void>;
  demoLoginAs: (role: Role) => void;
  // helpers
  comicBySlug: (slug: string) => Comic | undefined;
  chaptersOf: (comicId: string) => Chapter[];
  latestChapter: (comicId: string) => Chapter | undefined;
  userById: (id: string) => User | undefined;
  toggleLibrary: (comicId: string, status?: LibraryStatus) => void;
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
    demo ? loadDb() : { ...seedDb(), comics: [], chapters: [], users: [], comments: [] });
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
      if (demo) { try { localStorage.setItem(DB_KEY, JSON.stringify(next)); } catch { /* quota */ } }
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
          id: ch.id, comicId: ch.comic_id, number: Number(ch.number), title: ch.title || '',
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
        bio: data?.bio || '',
        role: (data?.role as Role) || 'user',
        favoriteGenres: data?.favorite_genres || [],
        suspended: !!data?.suspended,
        createdAt: data?.created_at || new Date().toISOString(),
      };
      setDb((prev) => ({ ...prev, users: [profile, ...prev.users.filter((u) => u.id !== userId)] }));
      setSessionUserId(userId);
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
      .sort((a, b) => a.number - b.number),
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

  const toggleLibrary = useCallback((comicId: string, status: LibraryStatus = 'reading') => {
    if (!user) return;
    update((d) => {
      const existing = d.library.find((e) => e.userId === user.id && e.comicId === comicId);
      if (existing && existing.status === status)
        return { ...d, library: d.library.filter((e) => e !== existing) };
      if (existing)
        return { ...d, library: d.library.map((e) => e === existing ? { ...e, status, updatedAt: new Date().toISOString() } : e) };
      return { ...d, library: [...d.library, { userId: user.id, comicId, status, updatedAt: new Date().toISOString() }] };
    });
  }, [user, update]);

  const toggleFollow = useCallback((comicId: string) => {
    if (!user) return;
    update((d) => d.follows.some((f) => f.userId === user.id && f.comicId === comicId)
      ? { ...d, follows: d.follows.filter((f) => !(f.userId === user.id && f.comicId === comicId)) }
      : { ...d, follows: [...d.follows, { userId: user.id, comicId }] });
  }, [user, update]);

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
      void supabase.from('reading_progress').upsert({
        user_id: user.id, comic_id: comicId, chapter_id: chapterId, page, percent,
        updated_at: new Date().toISOString(),
      });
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
    login, register, logout, resetPassword, demoLoginAs,
    comicBySlug, chaptersOf, latestChapter, userById,
    toggleLibrary, toggleFollow, saveProgress, notify, resetDemo,
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

import { useEffect, useMemo, useRef, useState } from 'react';
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Bell, BookOpen, Compass, Flame, Home, Library, LogOut, Menu, Search,
  Settings, Shield, Sparkles, TrendingUp, User as UserIcon, X, Crown,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { Avatar, Cover, Logo } from './ui';

const NAV = [
  { to: '/', key: 'home', icon: Home },
  { to: '/explore', key: 'explore', icon: Compass },
  { to: '/manhwa', key: 'manhwa', icon: BookOpen },
  { to: '/manga', key: 'manga', icon: BookOpen },
  { to: '/latest', key: 'latest', icon: Sparkles },
  { to: '/genres', key: 'genres', icon: Flame },
  { to: '/community', key: 'community', icon: UserIcon },
] as const;

export function SearchOverlay({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { t, lang } = useI18n();
  const { db } = useStore();
  const navigate = useNavigate();
  const [q, setQ] = useState('');
  const [recent, setRecent] = useState<string[]>(() => {
    try { return JSON.parse(localStorage.getItem('aw-search-history') || '[]'); } catch { return []; }
  });
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => { if (open) { setQ(''); setTimeout(() => inputRef.current?.focus(), 60); } }, [open ]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') onClose(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    if (!needle) return [];
    return db.comics.filter((c) => c.published && (
      c.title.toLowerCase().includes(needle) || c.titleFa.includes(q.trim()) ||
      c.author.toLowerCase().includes(needle) || c.artist.toLowerCase().includes(needle) ||
      c.genres.some((g) => g.toLowerCase().includes(needle)) ||
      c.altTitles.some((a) => a.toLowerCase().includes(needle))
    )).slice(0, 8);
  }, [q, db.comics]);

  const go = (path: string, term?: string) => {
    if (term) {
      const next = [term, ...recent.filter((r) => r !== term)].slice(0, 6);
      setRecent(next);
      localStorage.setItem('aw-search-history', JSON.stringify(next));
    }
    onClose();
    navigate(path);
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-[80] bg-black/70 backdrop-blur-sm p-3 sm:p-4 pt-[max(12px,env(safe-area-inset-top))] sm:pt-[10vh]"
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
          onClick={onClose}>
          <motion.div className="glass max-w-xl mx-auto rounded-3xl overflow-hidden shadow-card"
            initial={{ y: -18, scale: .98 }} animate={{ y: 0, scale: 1 }} exit={{ y: -12, opacity: 0 }}
            onClick={(e) => e.stopPropagation()}>
            <div className="flex items-center gap-3 px-5 py-4 border-b border-aw-purple/20">
              <Search className="text-aw-purple" size={20} />
              <input ref={inputRef} value={q} onChange={(e) => setQ(e.target.value)}
                placeholder={t('searchHint')}
                className="flex-1 min-w-0 bg-transparent text-base sm:text-lg placeholder:text-aw-muted/70 border-0"
                style={{ boxShadow: 'none' }}
                onKeyDown={(e) => { if (e.key === 'Enter' && q.trim()) go(`/explore?q=${encodeURIComponent(q.trim())}`, q.trim()); }} />
              <button onClick={onClose} aria-label="Close" className="grid place-items-center min-w-11 min-h-11 shrink-0"><X size={20} /></button>
            </div>
            <div className="max-h-[70dvh] sm:max-h-[55vh] overflow-y-auto p-3">
              {results.map((c) => (
                <button key={c.id} onClick={() => go(`/comic/${c.slug}`, q.trim())}
                  className="w-full flex items-center gap-3 p-2 rounded-2xl hover:bg-aw-surface text-start transition">
                  <Cover comic={c} className="w-11 h-16 rounded-lg shrink-0" />
                  <span>
                    <span className="block font-bold">{lang === 'fa' ? c.titleFa : c.title}</span>
                    <span className="block text-xs text-aw-muted uppercase">{c.type} · {c.author}</span>
                  </span>
                </button>
              ))}
              {q.trim() && !results.length && (
                <p className="text-center text-aw-muted py-8">{t('noResults')}</p>
              )}
              {!q.trim() && (
                <div className="p-2 space-y-4">
                  {recent.length > 0 && (
                    <div>
                      <div className="text-xs font-bold text-aw-muted mb-2">{t('recentSearches')}</div>
                      <div className="flex flex-wrap gap-1.5">
                        {recent.map((r) => <button key={r} className="chip" onClick={() => go(`/explore?q=${encodeURIComponent(r)}`, r)}>{r}</button>)}
                        <button className="chip" onClick={() => { setRecent([]); localStorage.removeItem('aw-search-history'); }}>{t('clearAll')}</button>
                      </div>
                    </div>
                  )}
                  <div>
                    <div className="text-xs font-bold text-aw-muted mb-2">{t('popularSearches')}</div>
                    <div className="flex flex-wrap gap-1.5">
                      {['Action', 'Fantasy', 'Romance', 'Martial Arts'].map((g) => (
                        <button key={g} className="chip" onClick={() => go(`/explore?genre=${encodeURIComponent(g)}`)}>{g}</button>
                      ))}
                    </div>
                  </div>
                </div>
              )}
            </div>
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

export function Layout() {
  const { t, lang, setLang } = useI18n();
  const { user, db, demo, logout } = useStore();
  const [searchOpen, setSearchOpen] = useState(false);
  const [menuOpen, setMenuOpen] = useState(false);
  const [userMenu, setUserMenu] = useState(false);
  const userMenuRef = useRef<HTMLDivElement>(null);
  const location = useLocation();
  const unread = user ? db.notifications.filter((n) => n.userId === user.id && !n.read).length : 0;

  useEffect(() => { setMenuOpen(false); setUserMenu(false); }, [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = menuOpen || searchOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen, searchOpen]);
  useEffect(() => {
    if (!userMenu) return;
    const close = (e: Event) => {
      if (!userMenuRef.current?.contains(e.target as Node)) setUserMenu(false);
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('touchstart', close);
    return () => { document.removeEventListener('mousedown', close); document.removeEventListener('touchstart', close); };
  }, [userMenu]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setSearchOpen(true); }
      if (e.key === 'Escape') { setMenuOpen(false); setUserMenu(false); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, []);

  if (db.maintenance && user?.role !== 'owner') {
    return (
      <div className="min-h-screen grid place-items-center p-6 text-center">
        <div>
          <div className="text-6xl font-black grad-text mb-4">AW</div>
          <h1 className="text-2xl font-black">{t('maintenance')}</h1>
          <p className="text-aw-muted mt-2">{db.announcement || t('tagline')}</p>
          <Link to="/auth" className="inline-block mt-6 grad-btn text-white font-bold px-6 py-2.5 rounded-full">{t('login')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen flex flex-col">
      {db.announcement && (
        <div className="grad-btn text-white text-center text-sm font-semibold py-2 px-4">{db.announcement}</div>
      )}
      <header className="sticky top-0 z-[60] backdrop-blur-xl bg-aw-bg/75 border-b border-aw-purple/15">
        <div className="aw-container h-14 sm:h-16 flex items-center gap-2 sm:gap-4">
          <Logo />
          <nav className="hidden lg:flex items-center gap-1 ms-2">
            {NAV.map(({ to, key }) => (
              <NavLink key={to} to={to} end={to === '/'}
                className={({ isActive }) => `px-3 py-2 rounded-full text-sm font-semibold transition ${isActive ? 'text-white bg-aw-surface shadow-glow' : 'text-aw-muted hover:text-white'}`}>
                {t(key as never)}
              </NavLink>
            ))}
          </nav>
          <div className="flex-1" />
          <button onClick={() => setSearchOpen(true)} aria-label={t('search')}
            className="flex items-center justify-center gap-2 text-aw-muted hover:text-white border border-aw-purple/25 rounded-full min-w-11 min-h-11 px-3 py-2 text-sm transition">
            <Search size={17} />
            <span className="hidden md:inline">{t('search')}</span>
            <kbd className="hidden md:inline text-[10px] bg-aw-surface rounded px-1.5 py-0.5">Ctrl K</kbd>
          </button>
          <button onClick={() => setLang(lang === 'fa' ? 'en' : 'fa')}
            className="font-black text-sm border border-aw-purple/25 rounded-full min-w-11 min-h-11 px-3 py-2 hover:border-aw-purple/70 transition" aria-label={t('language')}>
            {lang === 'fa' ? 'EN' : 'فا'}
          </button>
          {user ? (
            <>
              <Link to="/notifications" className="relative grid place-items-center min-w-11 min-h-11 text-aw-muted hover:text-white" aria-label={t('notifications')}>
                <Bell size={20} />
                {unread > 0 && <span className="absolute top-0.5 end-0.5 bg-aw-pink text-white text-[10px] font-bold rounded-full min-w-4 h-4 grid place-items-center px-0.5">{unread}</span>}
              </Link>
              <div className="relative" ref={userMenuRef}>
                <button onClick={() => setUserMenu((v) => !v)} aria-label={t('profile')}><Avatar user={user} /></button>
                <AnimatePresence>
                  {userMenu && (
                    <motion.div initial={{ opacity: 0, y: 6 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 4 }}
                      className="absolute end-0 top-12 w-56 glass rounded-2xl p-2 shadow-card z-50">
                      <div className="px-3 py-2 border-b border-aw-purple/15 mb-1">
                        <div className="font-bold">{user.displayName}</div>
                        <div className="text-xs text-aw-muted">@{user.username} · {user.role}</div>
                      </div>
                      {[
                        { to: `/profile/${user.username}`, icon: UserIcon, label: t('profile') },
                        { to: '/library', icon: Library, label: t('library') },
                        { to: '/history', icon: BookOpen, label: t('history') },
                        { to: '/settings', icon: Settings, label: t('settings') },
                        ...(user.role === 'admin' || user.role === 'owner' || user.role === 'moderator'
                          ? [{ to: '/admin', icon: Shield, label: t('admin') }] : []),
                        ...(user.role === 'owner' ? [{ to: '/owner', icon: Crown, label: t('owner') }] : []),
                      ].map(({ to, icon: Icon, label }) => (
                        <Link key={to} to={to} className="flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-aw-surface text-sm font-semibold">
                          <Icon size={16} className="text-aw-purple" />{label}
                        </Link>
                      ))}
                      <button onClick={() => void logout()} className="w-full flex items-center gap-2.5 px-3 py-2 rounded-xl hover:bg-aw-surface text-sm font-semibold text-rose-300">
                        <LogOut size={16} />{t('logout')}
                      </button>
                    </motion.div>
                  )}
                </AnimatePresence>
              </div>
            </>
          ) : (
            <Link to="/auth" className="grad-btn text-white font-bold text-sm px-4 min-h-11 inline-flex items-center rounded-full shadow-glow">{t('login')}</Link>
          )}
          <button className="lg:hidden grid place-items-center min-w-11 min-h-11" onClick={() => setMenuOpen((v) => !v)} aria-label="Menu" aria-expanded={menuOpen}>
            {menuOpen ? <X size={22} /> : <Menu size={22} />}
          </button>
        </div>
      </header>
        <AnimatePresence>
          {menuOpen && (
            <>
              <motion.div initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
                className="lg:hidden fixed inset-0 z-[65] bg-black/60 backdrop-blur-sm" onClick={() => setMenuOpen(false)} />
              <motion.nav initial={{ y: '100%' }} animate={{ y: 0 }} exit={{ y: '100%' }}
                transition={{ type: 'spring', stiffness: 260, damping: 30, mass: 0.9 }}
                className="lg:hidden fixed inset-x-0 bottom-0 z-[66] glass rounded-t-[2rem] shadow-card max-h-[82dvh] overflow-y-auto"
                style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 16px)' }} aria-label="Menu">
                <div className="mx-auto mt-3 h-1.5 w-12 rounded-full bg-aw-purple/40" />
                <div className="p-4 grid grid-cols-2 gap-2">
                  {[
                    ...NAV,
                    { to: '/trending', key: 'trending', icon: TrendingUp },
                    { to: '/library', key: 'library', icon: Library },
                    { to: '/history', key: 'history', icon: BookOpen },
                    { to: '/notifications', key: 'notifications', icon: Bell },
                    { to: '/settings', key: 'settings', icon: Settings },
                    ...(user && (user.role === 'admin' || user.role === 'owner' || user.role === 'moderator')
                      ? [{ to: '/admin', key: 'admin', icon: Shield }] : []),
                    ...(user?.role === 'owner' ? [{ to: '/owner', key: 'owner', icon: Crown }] : []),
                  ].map(({ to, key, icon: Icon }) => (
                    <NavLink key={to + key} to={to} end={to === '/'} onClick={() => setMenuOpen(false)}
                      className={({ isActive }) => `flex items-center gap-2.5 px-4 min-h-12 rounded-2xl font-semibold text-sm ${isActive ? 'grad-btn text-white' : 'bg-aw-surface/60 text-aw-muted'}`}>
                      <Icon size={18} />{t(key as never)}
                    </NavLink>
                  ))}
                </div>
              </motion.nav>
            </>
          )}
        </AnimatePresence>

      <main className="aw-container aw-main flex-1 w-full min-w-0">
        <Outlet />
      </main>

      <footer className="border-t border-aw-purple/15 bg-aw-bg2/60">
        <div className="aw-container py-10 grid md:grid-cols-3 gap-8">
          <div>
            <Logo />
            <p className="text-aw-muted text-sm mt-3 leading-relaxed">{t('aboutText')}</p>
            {demo && <span className="inline-block mt-3 text-[11px] font-bold px-2.5 py-1 rounded-full bg-amber-500/15 text-amber-300 border border-amber-400/30">{t('demoMode')}</span>}
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <span className="font-black mb-1">{t('explore')}</span>
            {NAV.slice(1, 6).map(({ to, key }) => (
              <Link key={to} to={to} className="text-aw-muted hover:text-white transition">{t(key as never)}</Link>
            ))}
          </div>
          <div className="flex flex-col gap-2 text-sm">
            <span className="font-black mb-1">ANIME WORLD</span>
            <Link to="/community" className="text-aw-muted hover:text-white transition">{t('community')}</Link>
            <Link to="/genres" className="text-aw-muted hover:text-white transition">{t('genres')}</Link>
            <Link to="/settings" className="text-aw-muted hover:text-white transition">{t('settings')}</Link>
            <span className="text-aw-muted/70 mt-2">{t('tagline')}</span>
          </div>
        </div>
        <div className="text-center text-xs text-aw-muted/60 pb-[calc(var(--bottom-nav-h)+env(safe-area-inset-bottom)+24px)] lg:pb-6">© {new Date().getFullYear()} ANIME WORLD — AW · {t('slogan')}</div>
      </footer>

      {/* Mobile bottom navigation */}
      <nav className="bottom-nav lg:hidden fixed bottom-0 inset-x-0 z-[60] backdrop-blur-xl bg-aw-bg/90 border-t border-aw-purple/20" aria-label="Mobile">
        <div className="grid grid-cols-5">
          {[
            { to: '/', icon: Home, key: 'home' },
            { to: '/explore', icon: Compass, key: 'explore' },
            { to: '/library', icon: Library, key: 'library' },
            { to: '/latest', icon: Sparkles, key: 'latest' },
            { to: user ? `/profile/${user.username}` : '/auth', icon: UserIcon, key: 'profile' },
          ].map(({ to, icon: Icon, key }) => (
            <NavLink key={key} to={to} end={to === '/'}
              className={({ isActive }) => `relative flex flex-col items-center justify-center gap-1 py-2 text-[11px] font-bold ${isActive ? 'text-white' : 'text-aw-muted'}`}>
              {({ isActive }) => (<>
                <span className={`grid place-items-center w-12 h-7 rounded-full transition ${isActive ? 'grad-btn shadow-glow' : ''}`}>
                  <Icon size={20} />
                </span>
                {t(key as never)}
              </>)}
            </NavLink>
          ))}
        </div>
      </nav>

      <SearchOverlay open={searchOpen} onClose={() => setSearchOpen(false)} />
    </div>
  );
}

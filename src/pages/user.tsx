import { useMemo, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { Bell, BookOpen, CheckCheck, Crown, Globe, Lock, Plus, Trash2 } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { GENRES, GENRE_FA, uid, type LibraryStatus, type Role } from '../lib/types';
import { AW_LOGO, Avatar, ComicCard, Cover, EmptyState, Logo } from '../components/ui';
import { CommentThread } from './ComicDetail';

function RequireAuth({ children }: { children: React.ReactNode }) {
  const { user } = useStore();
  const { t } = useI18n();
  if (!user) {
    return (
      <div className="pt-16 text-center">
        <EmptyState title={t('loginRequired')} />
        <Link to="/auth" className="inline-block mt-6 grad-btn text-white font-black px-8 py-3 rounded-full shadow-glow">{t('login')}</Link>
      </div>
    );
  }
  return <>{children}</>;
}

const LIB_TABS: { key: LibraryStatus | 'all' | 'following'; labelKey: string }[] = [
  { key: 'all', labelKey: 'all' }, { key: 'reading', labelKey: 'reading' },
  { key: 'favorite', labelKey: 'favorite' }, { key: 'planned', labelKey: 'planned' },
  { key: 'paused', labelKey: 'paused' }, { key: 'completed', labelKey: 'completed' },
  { key: 'following', labelKey: 'following' },
];

export function LibraryPage() {
  const { t } = useI18n();
  const { db, user, update } = useStore();
  const [tab, setTab] = useState<(typeof LIB_TABS)[number]['key']>('all');
  const [listName, setListName] = useState('');
  const [listPublic, setListPublic] = useState(false);

  const comics = useMemo(() => {
    if (!user) return [];
    if (tab === 'following')
      return db.follows.filter((f) => f.userId === user.id)
        .map((f) => db.comics.find((c) => c.id === f.comicId)).filter(Boolean) as typeof db.comics;
    return db.library
      .filter((e) => e.userId === user.id && (tab === 'all' || e.status === tab))
      .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt))
      .map((e) => db.comics.find((c) => c.id === e.comicId)).filter(Boolean) as typeof db.comics;
  }, [db, user, tab]);

  const myLists = user ? db.lists.filter((l) => l.userId === user.id) : [];

  return (
    <RequireAuth>
      <div className="pt-8">
        <h1 className="text-3xl md:text-4xl font-black">{t('library')} <span className="grad-text">AW</span></h1>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-6 pb-1">
          {LIB_TABS.map(({ key, labelKey }) => (
            <button key={key} onClick={() => setTab(key)} className={`chip !px-4 !py-2 ${tab === key ? 'active' : ''}`}>
              {t(labelKey as never)}
            </button>
          ))}
        </div>
        {comics.length ? (
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-4 mt-6">
            {comics.map((c) => <ComicCard key={c.id} comic={c} />)}
          </div>
        ) : (
          <div className="mt-8"><EmptyState title={t('emptyLibrary')} hint={t('emptyLibraryHint')} /></div>
        )}

        <section className="mt-14">
          <h2 className="text-2xl font-black">{t('myLists')}</h2>
          <form className="flex flex-wrap gap-2 mt-4" onSubmit={(e) => {
            e.preventDefault();
            if (!user || !listName.trim()) return;
            update((d) => ({ ...d, lists: [...d.lists, { id: uid(), userId: user.id, name: listName.trim(), isPublic: listPublic, comicIds: [] }] }));
            setListName('');
          }}>
            <input value={listName} onChange={(e) => setListName(e.target.value)}
              placeholder={t('newList')} className="field !w-64" />
            <label className="flex items-center gap-1.5 text-sm text-aw-muted cursor-pointer">
              <input type="checkbox" checked={listPublic} onChange={(e) => setListPublic(e.target.checked)} className="accent-purple-500" />
              {t('publicList')}
            </label>
            <button className="grad-btn text-white font-bold px-5 py-2.5 rounded-full flex items-center gap-1.5">
              <Plus size={16} />{t('create')}
            </button>
          </form>
          <div className="grid md:grid-cols-2 gap-4 mt-5">
            {myLists.map((list) => (
              <div key={list.id} className="glass rounded-3xl p-5">
                <div className="flex items-center gap-2">
                  <b className="text-lg">{list.name}</b>
                  <span className="text-xs text-aw-muted flex items-center gap-1">
                    {list.isPublic ? <Globe size={12} /> : <Lock size={12} />}
                    {t(list.isPublic ? 'publicList' : 'privateList')}
                  </span>
                  <button className="ms-auto text-rose-300 p-1.5" aria-label={t('delete')}
                    onClick={() => update((d) => ({ ...d, lists: d.lists.filter((l) => l.id !== list.id) }))}>
                    <Trash2 size={16} />
                  </button>
                </div>
                <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar">
                  {list.comicIds.map((id) => {
                    const c = db.comics.find((x) => x.id === id);
                    return c ? (
                      <Link key={id} to={`/comic/${c.slug}`} className="shrink-0">
                        <Cover comic={c} className="w-16 h-24 rounded-xl" />
                      </Link>
                    ) : null;
                  })}
                  {!list.comicIds.length && <p className="text-sm text-aw-muted">{t('emptyLibraryHint')}</p>}
                </div>
                <AddToList listId={list.id} />
              </div>
            ))}
          </div>
        </section>
      </div>
    </RequireAuth>
  );
}

function AddToList({ listId }: { listId: string }) {
  const { t } = useI18n();
  const { db, update } = useStore();
  const [comicId, setComicId] = useState('');
  return (
    <form className="flex gap-2 mt-4" onSubmit={(e) => {
      e.preventDefault();
      if (!comicId) return;
      update((d) => ({
        ...d,
        lists: d.lists.map((l) => l.id === listId && !l.comicIds.includes(comicId)
          ? { ...l, comicIds: [...l.comicIds, comicId] } : l),
      }));
      setComicId('');
    }}>
      <select value={comicId} onChange={(e) => setComicId(e.target.value)} className="field flex-1">
        <option value="">{t('comics')}…</option>
        {db.comics.filter((c) => c.published).map((c) => (
          <option key={c.id} value={c.id}>{c.title}</option>
        ))}
      </select>
      <button className="chip !px-4"><Plus size={14} />{t('create')}</button>
    </form>
  );
}

export function HistoryPage() {
  const { t, lang } = useI18n();
  const { db, user, update } = useStore();
  const entries = user
    ? db.history.filter((h) => h.userId === user.id).sort((a, b) => +new Date(b.at) - +new Date(a.at))
    : [];
  return (
    <RequireAuth>
      <div className="pt-8 max-w-3xl">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl md:text-4xl font-black">{t('history')} <span className="grad-text">AW</span></h1>
          {entries.length > 0 && (
            <button className="chip" onClick={() => user && update((d) => ({
              ...d,
              history: d.history.filter((h) => h.userId !== user.id),
              progress: d.progress.filter((p) => p.userId !== user.id),
            }))}>{t('clearAll')}</button>
          )}
        </div>
        <div className="space-y-2.5 mt-7">
          {entries.map((h) => {
            const comic = db.comics.find((c) => c.id === h.comicId);
            const chapter = db.chapters.find((c) => c.id === h.chapterId);
            if (!comic || !chapter) return null;
            const prog = db.progress.find((p) => p.userId === user!.id && p.comicId === comic.id);
            return (
              <Link key={h.id} to={`/read/${comic.slug}/${chapter.id}`}
                className="glass rounded-2xl p-3 flex items-center gap-4 hover:border-aw-purple/50 transition">
                <Cover comic={comic} className="w-12 h-[4.5rem] rounded-xl shrink-0" />
                <div className="flex-1 min-w-0">
                  <div className="font-black truncate">{lang === 'fa' ? comic.titleFa : comic.title}</div>
                  <div className="text-sm text-aw-muted">
                    {t('chapter')} {chapter.number} · {new Date(h.at).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US')}
                  </div>
                  {prog && prog.chapterId === chapter.id && (
                    <div className="h-1.5 rounded-full bg-aw-surface mt-2 overflow-hidden max-w-xs">
                      <div className="h-full grad-btn" style={{ width: `${prog.percent}%` }} />
                    </div>
                  )}
                </div>
                <BookOpen className="text-aw-purple shrink-0" size={19} />
              </Link>
            );
          })}
          {!entries.length && <EmptyState title={t('emptyHistory')} />}
        </div>
      </div>
    </RequireAuth>
  );
}

export function NotificationsPage() {
  const { t } = useI18n();
  const { db, user, update } = useStore();
  const items = user
    ? db.notifications.filter((n) => n.userId === user.id).sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt))
    : [];
  return (
    <RequireAuth>
      <div className="pt-8 max-w-3xl">
        <div className="flex items-center justify-between">
          <h1 className="text-3xl md:text-4xl font-black">{t('notifications')} <span className="grad-text">AW</span></h1>
          {items.some((n) => !n.read) && (
            <button className="chip" onClick={() => user && update((d) => ({
              ...d,
              notifications: d.notifications.map((n) => n.userId === user.id ? { ...n, read: true } : n),
            }))}><CheckCheck size={14} />{t('markAllRead')}</button>
          )}
        </div>
        <div className="space-y-2.5 mt-7">
          {items.map((n) => (
            <div key={n.id} className={`glass rounded-2xl p-4 flex gap-3 ${n.read ? 'opacity-65' : 'border-aw-purple/50'}`}>
              <span className="w-10 h-10 grid place-items-center rounded-xl grad-btn text-white shrink-0"><Bell size={17} /></span>
              <div className="flex-1 min-w-0">
                <Link to={n.link || '/'} className="font-black hover:text-aw-purple transition"
                  onClick={() => update((d) => ({ ...d, notifications: d.notifications.map((x) => x.id === n.id ? { ...x, read: true } : x) }))}>
                  {n.title}
                </Link>
                <p className="text-sm text-aw-muted mt-0.5">{n.body}</p>
                <p className="text-[11px] text-aw-muted/70 mt-1">{new Date(n.createdAt).toLocaleString()}</p>
              </div>
              <button className="text-rose-300 p-1 self-start" aria-label={t('delete')}
                onClick={() => update((d) => ({ ...d, notifications: d.notifications.filter((x) => x.id !== n.id) }))}>
                <Trash2 size={15} />
              </button>
            </div>
          ))}
          {!items.length && <EmptyState title={t('emptyNotifications')} />}
        </div>
      </div>
    </RequireAuth>
  );
}

export function ProfilePage() {
  const { username } = useParams();
  const { t, lang } = useI18n();
  const { db, user } = useStore();
  const profile = db.users.find((u) => u.username.toLowerCase() === (username || '').toLowerCase());
  if (!profile) return <div className="pt-16"><EmptyState title={t('notFound')} /></div>;
  const isSelf = user?.id === profile.id;
  const followed = db.follows.filter((f) => f.userId === profile.id)
    .map((f) => db.comics.find((c) => c.id === f.comicId)).filter(Boolean) as typeof db.comics;
  const completedChapters = new Set(db.history.filter((h) => h.userId === profile.id).map((h) => h.chapterId)).size;
  const publicLists = db.lists.filter((l) => l.userId === profile.id && (l.isPublic || isSelf));
  const genreCounts = new Map<string, number>();
  for (const h of db.history.filter((x) => x.userId === profile.id)) {
    const c = db.comics.find((x) => x.id === h.comicId);
    c?.genres.forEach((g) => genreCounts.set(g, (genreCounts.get(g) || 0) + 1));
  }
  const topGenres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 5);

  return (
    <div className="pt-8">
      <div className="glass rounded-[2rem] p-7 md:p-9 flex flex-col sm:flex-row items-center sm:items-start gap-6 text-center sm:text-start">
        <Avatar user={profile} size={104} />
        <div className="flex-1">
          <h1 className="text-3xl font-black flex items-center gap-2 justify-center sm:justify-start">
            {profile.displayName}
            {profile.role === 'owner' && <Crown className="text-amber-300" size={22} />}
          </h1>
          <p className="text-aw-muted">@{profile.username} · {profile.role} · {t('joined')} {new Date(profile.createdAt).toLocaleDateString(lang === 'fa' ? 'fa-IR' : 'en-US')}</p>
          {profile.bio && <p className="mt-2.5 leading-relaxed">{profile.bio}</p>}
          {profile.favoriteGenres.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3 justify-center sm:justify-start">
              {profile.favoriteGenres.map((g) => (
                <Link key={g} to={`/explore?genre=${encodeURIComponent(g)}`} className="chip">{lang === 'fa' ? GENRE_FA[g] || g : g}</Link>
              ))}
            </div>
          )}
        </div>
        <div className="grid grid-cols-2 gap-3 text-center">
          <div className="bg-aw-surface/70 rounded-2xl px-5 py-3.5">
            <div className="text-2xl font-black grad-text">{completedChapters}</div>
            <div className="text-[11px] text-aw-muted font-bold">{t('chaptersRead')}</div>
          </div>
          <div className="bg-aw-surface/70 rounded-2xl px-5 py-3.5">
            <div className="text-2xl font-black grad-text">{followed.length}</div>
            <div className="text-[11px] text-aw-muted font-bold">{t('followedSeries')}</div>
          </div>
        </div>
      </div>

      {topGenres.length > 0 && (
        <section className="mt-9">
          <h2 className="text-xl font-black mb-3">{t('favoriteGenres')}</h2>
          <div className="flex flex-wrap gap-1.5">
            {topGenres.map(([g, n]) => (
              <span key={g} className="chip">{lang === 'fa' ? GENRE_FA[g] || g : g} · {n}</span>
            ))}
          </div>
        </section>
      )}

      {followed.length > 0 && (
        <section className="mt-9">
          <h2 className="text-xl font-black mb-4">{t('followedSeries')}</h2>
          <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-4">
            {followed.map((c) => <ComicCard key={c.id} comic={c} />)}
          </div>
        </section>
      )}

      {publicLists.length > 0 && (
        <section className="mt-9">
          <h2 className="text-xl font-black mb-4">{t('myLists')}</h2>
          <div className="grid md:grid-cols-2 gap-4">
            {publicLists.map((list) => (
              <div key={list.id} className="glass rounded-3xl p-5">
                <b>{list.name}</b>
                <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar">
                  {list.comicIds.map((id) => {
                    const c = db.comics.find((x) => x.id === id);
                    return c ? <Link key={id} to={`/comic/${c.slug}`} className="shrink-0"><Cover comic={c} className="w-16 h-24 rounded-xl" /></Link> : null;
                  })}
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

export function SettingsPage() {
  const { t, lang, setLang } = useI18n();
  const { user, update, demo, demoLoginAs, prefs, setPrefs, resetDemo } = useStore();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saved, setSaved] = useState(false);
  const [accent, setAccent] = useState(localStorage.getItem('aw-accent') || '#a855f7');
  const [largeText, setLargeText] = useState(localStorage.getItem('aw-large-text') === '1');
  const [chapterAlerts, setChapterAlerts] = useState(localStorage.getItem('aw-chapter-alerts') !== '0');

  if (!user) return <RequireAuth><div /></RequireAuth>;

  const saveProfile = () => {
    update((d) => ({
      ...d,
      users: d.users.map((u) => u.id === user.id ? { ...u, displayName: displayName.trim() || u.displayName, bio } : u),
    }));
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  const toggleGenre = (g: string) => {
    update((d) => ({
      ...d,
      users: d.users.map((u) => u.id === user.id
        ? { ...u, favoriteGenres: u.favoriteGenres.includes(g) ? u.favoriteGenres.filter((x) => x !== g) : [...u.favoriteGenres, g] }
        : u),
    }));
  };

  return (
    <div className="pt-8 max-w-3xl space-y-6">
      <h1 className="text-3xl md:text-4xl font-black">{t('settings')} <span className="grad-text">AW</span></h1>

      <section className="glass rounded-3xl p-6 space-y-4">
        <h2 className="font-black text-lg">{t('account')}</h2>
        <div className="flex items-center gap-4">
          <Avatar user={user} size={56} />
          <div>
            <b>{user.displayName}</b>
            <div className="text-sm text-aw-muted">@{user.username} · {user.email} · {user.role}</div>
          </div>
        </div>
        <label className="block">
          <span className="text-sm font-bold text-aw-muted">{t('displayName')}</span>
          <input value={displayName} onChange={(e) => setDisplayName(e.target.value)} className="field mt-1" />
        </label>
        <label className="block">
          <span className="text-sm font-bold text-aw-muted">{t('bio')}</span>
          <textarea value={bio} onChange={(e) => setBio(e.target.value)} rows={3} className="field mt-1 resize-none" />
        </label>
        <div>
          <div className="text-sm font-bold text-aw-muted mb-2">{t('favoriteGenres')}</div>
          <div className="flex flex-wrap gap-1.5">
            {GENRES.map((g) => (
              <button key={g} onClick={() => toggleGenre(g)}
                className={`chip ${user.favoriteGenres.includes(g) ? 'active' : ''}`}>
                {lang === 'fa' ? GENRE_FA[g] : g}
              </button>
            ))}
          </div>
        </div>
        <button onClick={saveProfile} className="grad-btn text-white font-bold px-6 py-2.5 rounded-full">
          {saved ? '✓ ' : ''}{t('save')}
        </button>
      </section>

      <section className="glass rounded-3xl p-6 space-y-4">
        <h2 className="font-black text-lg">{t('appearance')}</h2>
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-aw-muted">{t('language')}</span>
          <button className={`chip ${lang === 'fa' ? 'active' : ''}`} onClick={() => setLang('fa')}>فارسی</button>
          <button className={`chip ${lang === 'en' ? 'active' : ''}`} onClick={() => setLang('en')}>English</button>
        </div>
        <div className="flex items-center gap-3">
          <span className="text-sm font-bold text-aw-muted">{t('accent')}</span>
          {['#a855f7', '#ec4899', '#22d3ee', '#818cf8'].map((c) => (
            <button key={c} aria-label={c} onClick={() => {
              setAccent(c);
              localStorage.setItem('aw-accent', c);
              document.documentElement.style.setProperty('--aw-accent', c);
            }} className={`w-8 h-8 rounded-full border-2 ${accent === c ? 'border-white' : 'border-transparent'}`}
              style={{ background: c }} />
          ))}
        </div>
        <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold">
          <input type="checkbox" checked={largeText} className="accent-purple-500"
            onChange={(e) => {
              setLargeText(e.target.checked);
              localStorage.setItem('aw-large-text', e.target.checked ? '1' : '0');
              document.documentElement.style.fontSize = e.target.checked ? '18px' : '';
            }} />
          {t('largerText')}
        </label>
      </section>

      <section className="glass rounded-3xl p-6 space-y-4">
        <h2 className="font-black text-lg">{t('readerDefaults')}</h2>
        <div className="flex flex-wrap gap-1.5">
          <button className={`chip ${prefs.mode === 'vertical' ? 'active' : ''}`} onClick={() => setPrefs({ mode: 'vertical' })}>{t('vertical')}</button>
          <button className={`chip ${prefs.mode === 'page' ? 'active' : ''}`} onClick={() => setPrefs({ mode: 'page' })}>{t('pageMode')}</button>
          <button className={`chip ${prefs.direction === 'rtl' ? 'active' : ''}`} onClick={() => setPrefs({ direction: 'rtl' })}>RTL</button>
          <button className={`chip ${prefs.direction === 'ltr' ? 'active' : ''}`} onClick={() => setPrefs({ direction: 'ltr' })}>LTR</button>
        </div>
        <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold">
          <input type="checkbox" checked={prefs.autoNext} className="accent-purple-500"
            onChange={(e) => setPrefs({ autoNext: e.target.checked })} />
          {t('autoNext')}
        </label>
      </section>

      <section className="glass rounded-3xl p-6 space-y-3">
        <h2 className="font-black text-lg">{t('notificationPrefs')}</h2>
        <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold">
          <input type="checkbox" checked={chapterAlerts} className="accent-purple-500"
            onChange={(e) => {
              setChapterAlerts(e.target.checked);
              localStorage.setItem('aw-chapter-alerts', e.target.checked ? '1' : '0');
            }} />
          {t('newChapterAlerts')}
        </label>
      </section>

      {demo && (
        <section className="glass rounded-3xl p-6 space-y-4 border-amber-400/30">
          <h2 className="font-black text-lg">{t('demoRoleSwitcher')}</h2>
          <div className="flex flex-wrap gap-1.5">
            {(['owner', 'admin', 'user'] as Role[]).map((r) => (
              <button key={r} onClick={() => demoLoginAs(r)}
                className={`chip !px-4 !py-2 ${user.role === r ? 'active' : ''}`}>{r}</button>
            ))}
          </div>
          <div className="pt-2 border-t border-aw-purple/15">
            <button onClick={() => { if (confirm(t('resetDemoHint'))) resetDemo(); }}
              className="chip !text-rose-300 !border-rose-400/40">{t('resetDemo')}</button>
            <p className="text-xs text-aw-muted mt-2">{t('resetDemoHint')}</p>
          </div>
        </section>
      )}
    </div>
  );
}

export function CommunityPage() {
  const { t } = useI18n();
  const { db } = useStore();
  const popular = [...db.comics].filter((c) => c.published).sort((a, b) => b.views - a.views).slice(0, 6);
  return (
    <div className="pt-8 grid lg:grid-cols-[1fr_340px] gap-8">
      <div>
        <div className="flex items-center gap-4">
          <img src={AW_LOGO} alt="ANIME WORLD official mascot" className="w-16 h-16 rounded-2xl object-contain bg-black shadow-glow border border-aw-purple/40" />
          <div>
            <h1 className="text-3xl md:text-4xl font-black">{t('community')} <span className="grad-text">AW</span></h1>
            <p className="text-aw-muted text-sm mt-1">{t('aboutText')}</p>
          </div>
        </div>
        <h2 className="text-lg font-black mt-6 mb-4">{t('communityTitle')}</h2>
        <CommentThread comicId={null} />
      </div>
      <aside>
        <h2 className="text-lg font-black mb-4">{t('trending')}</h2>
        <div className="grid grid-cols-3 lg:grid-cols-2 gap-3">
          {popular.map((c) => <ComicCard key={c.id} comic={c} compact />)}
        </div>
      </aside>
    </div>
  );
}

export function AuthPage() {
  const { t } = useI18n();
  const { login, register, resetPassword, user, demo, db } = useStore();
  const navigate = useNavigate();
  const [mode, setMode] = useState<'login' | 'register'>('login');
  const [username, setUsername] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [info, setInfo] = useState('');
  const [busy, setBusy] = useState(false);

  if (user) return <Navigate to={`/profile/${user.username}`} replace />;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setError(''); setInfo(''); setBusy(true);
    const err = mode === 'login'
      ? await login(email.trim(), password)
      : await register(username.trim(), displayName.trim(), email.trim(), password);
    setBusy(false);
    if (err === 'CONFIRM_EMAIL') { setInfo(t('confirmEmailSent')); setMode('login'); setPassword(''); }
    else if (err) setError(err);
    else navigate('/');
  };

  return (
    <div className="pt-12 max-w-md mx-auto">
      <div className="text-center mb-7">
        <img src={AW_LOGO} alt="ANIME WORLD official mascot" className="w-32 h-32 rounded-[1.8rem] object-contain bg-black mx-auto shadow-glow border border-aw-purple/40" />
        <h1 className="text-2xl font-black mt-5">{mode === 'login' ? t('welcomeBack') : t('joinAw')}</h1>
        <p className="text-aw-muted text-sm mt-1">{t('slogan')}</p>
      </div>
      <form onSubmit={submit} className="glass rounded-[2rem] p-7 space-y-4 shadow-card">
        <div className="grid grid-cols-2 gap-1.5 bg-aw-bg2 rounded-full p-1">
          {(['login', 'register'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)}
              className={`py-2.5 rounded-full font-bold text-sm transition ${mode === m ? 'grad-btn text-white' : 'text-aw-muted'}`}>
              {t(m)}
            </button>
          ))}
        </div>
        {mode === 'register' && (
          <>
            <input value={username} onChange={(e) => setUsername(e.target.value)} required
              placeholder={t('username')} className="field" autoComplete="username" />
            <input value={displayName} onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t('displayName')} className="field" autoComplete="name" />
          </>
        )}
        <input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required
          placeholder={t('email')} className="field" autoComplete="email" dir="ltr" />
        <input type="password" value={password} onChange={(e) => setPassword(e.target.value)} required minLength={6}
          placeholder={t('password')} className="field" dir="ltr"
          autoComplete={mode === 'login' ? 'current-password' : 'new-password'} />
        {error && <p className="text-rose-300 text-sm font-semibold">{error}</p>}
        {info && <p className="text-emerald-300 text-sm font-semibold">{info}</p>}
        {mode === 'register' && !db.registrationOpen && (
          <p className="text-amber-300 text-sm font-semibold">{t('registrationOpen')}: ✕</p>
        )}
        <button disabled={busy} className="w-full grad-btn text-white font-black py-3.5 rounded-full shadow-glow disabled:opacity-50">
          {busy ? '…' : t(mode)}
        </button>
        {mode === 'login' && (
          <button type="button" className="w-full text-sm text-aw-muted hover:text-white transition"
            onClick={async () => {
              if (!email.trim()) { setError(t('email')); return; }
              await resetPassword(email.trim());
              setInfo(t('resetSent'));
            }}>
            {t('forgotPassword')}
          </button>
        )}
        {demo && <p className="text-xs text-aw-muted leading-relaxed border-t border-aw-purple/15 pt-3">{t('demoAccounts')}</p>}
      </form>
    </div>
  );
}

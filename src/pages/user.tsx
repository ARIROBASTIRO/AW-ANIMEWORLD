import { useMemo, useRef, useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Bell, BookOpen, Bookmark, ChartColumn, CheckCheck, Crown, Globe, Heart, LayoutGrid, Library, List, Lock, Plus, Share2, ShieldCheck, SlidersHorizontal, Trash2, UserPen } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { GENRES, GENRE_FA, uid, type LibraryStatus, type Role } from '../lib/types';
import { FancySelect, AW_LOGO, Avatar, ComicCard, Cover, EmptyState, Logo } from '../components/ui';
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

const STATUS_TABS: { key: LibraryStatus; labelKey: string }[] = [
  { key: 'reading', labelKey: 'currentlyReading' },
  { key: 'completed', labelKey: 'completed' },
  { key: 'planned', labelKey: 'planned' },
  { key: 'paused', labelKey: 'onHold' },
  { key: 'dropped', labelKey: 'dropped' },
  { key: 'favorite', labelKey: 'favorite' },
];

function progressOf(db: ReturnType<typeof useStore>['db'], userId: string, comicId: string, manual?: number) {
  const total = db.chapters.filter((c) => c.comicId === comicId && c.published).length;
  const prog = db.progress.find((p) => p.userId === userId && p.comicId === comicId);
  const ch = prog ? db.chapters.find((c) => c.id === prog.chapterId) : undefined;
  const current = manual ?? (ch ? ch.number : 0);
  const percent = total > 0 && current > 0
    ? Math.min(100, Math.round((current / total) * 100))
    : (prog?.percent || 0);
  return { total, current, percent };
}

function LibraryRow({ comicId, status, note, manualChapter, editable }: {
  comicId: string; status: LibraryStatus; note?: string; manualChapter?: number; editable?: boolean;
}) {
  const { t, lang } = useI18n();
  const { db, user, setLibraryStatus, removeFromLibrary } = useStore();
  const [openEdit, setOpenEdit] = useState(false);
  const [ch, setCh] = useState(manualChapter ? String(manualChapter) : '');
  const [nt, setNt] = useState(note || '');
  const comic = db.comics.find((c) => c.id === comicId);
  if (!comic || !user) return null;
  const { total, current, percent } = progressOf(db, user.id, comicId, manualChapter);
  return (
    <div className="glass rounded-3xl p-3 sm:p-4">
      <div className="flex gap-3 sm:gap-4">
        <Link to={`/comic/${comic.slug}`} className="shrink-0">
          <Cover comic={comic} className="w-16 h-24 sm:w-20 sm:h-[7.5rem] rounded-2xl" />
        </Link>
        <div className="flex-1 min-w-0">
          <div className="flex items-start gap-2">
            <Link to={`/comic/${comic.slug}`} className="font-black truncate hover:text-aw-purple transition">
              {lang === 'fa' ? comic.titleFa : comic.title}
            </Link>
            {current > 0 && (
              <span className="ms-auto shrink-0 text-[11px] font-black px-2 py-1 rounded-full bg-emerald-500/15 text-emerald-300 border border-emerald-400/30">
                {t('chapter')} {current}
              </span>
            )}
          </div>
          <p className="text-xs text-aw-muted mt-1 truncate">
            {comic.type === 'manhwa' ? t('manhwa') : t('manga')}
            {comic.genres.length ? ' · ' + comic.genres.map((g) => (lang === 'fa' ? GENRE_FA[g] || g : g)).join(' · ') : ''}
          </p>
          {total > 0 && <p className="text-xs text-aw-muted mt-0.5">{t('chapter')} {current}/{total}</p>}
          <div className="h-1.5 rounded-full bg-aw-surface mt-2.5 overflow-hidden">
            <div className="h-full grad-btn transition-all duration-500" style={{ width: `${percent}%` }} />
          </div>
          <p className="text-[11px] text-aw-muted mt-1">{t('readingProgress')} · {percent}%</p>
          {note && <p className="text-xs text-aw-muted mt-1.5 line-clamp-2">📝 {note}</p>}
          {editable && (
            <div className="flex flex-wrap items-center gap-2 mt-3">
              <FancySelect className="w-auto min-w-[9.5rem]" value={status} ariaLabel={t('status')}
                onChange={(v) => setLibraryStatus(comicId, v as LibraryStatus)}
                options={STATUS_TABS.map((s) => ({ value: s.key, label: t(s.labelKey as never) }))} />
              <button className="chip min-h-11" onClick={() => setOpenEdit((v) => !v)}>{t('edit')}</button>
              <button className="chip min-h-11 !text-rose-300 !border-rose-400/40"
                onClick={() => { if (confirm(t('confirmRemove'))) removeFromLibrary(comicId); }}>
                <Trash2 size={14} />{t('removeFromLibrary')}
              </button>
            </div>
          )}
          {editable && openEdit && (
            <form className="flex flex-wrap gap-2 mt-3" onSubmit={(e) => {
              e.preventDefault();
              setLibraryStatus(comicId, status, {
                note: nt.trim(),
                manualChapter: ch ? Math.max(0, Number(ch)) : undefined,
              });
              setOpenEdit(false);
            }}>
              <input type="number" min={0} value={ch} onChange={(e) => setCh(e.target.value)}
                placeholder={t('lastReadChapter')} className="field !w-40" inputMode="numeric" />
              <input value={nt} onChange={(e) => setNt(e.target.value)}
                placeholder={t('personalNote')} className="field flex-1 min-w-[10rem]" />
              <button className="grad-btn text-white font-bold px-5 min-h-11 rounded-full">{t('save')}</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function AddPreviouslyRead() {
  const { t, lang } = useI18n();
  const { db, setLibraryStatus } = useStore();
  const [q, setQ] = useState('');
  const [comicId, setComicId] = useState('');
  const [status, setStatus] = useState<LibraryStatus>('completed');
  const [ch, setCh] = useState('');
  const [note, setNote] = useState('');
  const [done, setDone] = useState(false);
  const matches = db.comics.filter((c) => c.published
    && (!q.trim() || c.title.toLowerCase().includes(q.trim().toLowerCase()) || c.titleFa.includes(q.trim()))).slice(0, 30);
  return (
    <section className="glass rounded-3xl p-5 mt-10">
      <h2 className="text-xl font-black flex items-center gap-2"><BookOpen className="text-aw-purple" size={20} />{t('addPreviouslyRead')}</h2>
      <form className="grid sm:grid-cols-2 gap-3 mt-4" onSubmit={(e) => {
        e.preventDefault();
        if (!comicId) return;
        setLibraryStatus(comicId, status, {
          note: note.trim(),
          manualChapter: ch ? Math.max(0, Number(ch)) : undefined,
        });
        setDone(true); setComicId(''); setCh(''); setNote('');
        setTimeout(() => setDone(false), 2500);
      }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchCatalog')} className="field" />
        <FancySelect value={comicId} onChange={setComicId} ariaLabel={t('comics')}
          options={[{ value: '', label: `${t('comics')}…` },
            ...matches.map((c) => ({ value: c.id, label: lang === 'fa' ? c.titleFa : c.title }))]} />
        <FancySelect value={status} onChange={(v) => setStatus(v as LibraryStatus)} ariaLabel={t('status')}
          options={STATUS_TABS.map((s) => ({ value: s.key, label: t(s.labelKey as never) }))} />
        <input type="number" min={0} value={ch} onChange={(e) => setCh(e.target.value)}
          placeholder={t('lastReadChapter')} className="field" inputMode="numeric" />
        <input value={note} onChange={(e) => setNote(e.target.value)}
          placeholder={t('personalNote')} className="field sm:col-span-2" />
        <button disabled={!comicId} className="grad-btn text-white font-black min-h-11 rounded-full disabled:opacity-40 sm:col-span-2">
          {done ? '✓ ' : ''}{t('addComic')}
        </button>
      </form>
      <p className="text-xs text-aw-muted mt-3">{t('notInCatalog')}</p>
    </section>
  );
}

export function LibraryPage() {
  const { t, lang } = useI18n();
  const { db, user, update } = useStore();
  const [params] = useSearchParams();
  const [tab, setTab] = useState<LibraryStatus | 'all' | 'following'>(
    (params.get('tab') as LibraryStatus) || 'all');
  const [q, setQ] = useState('');
  const [type, setType] = useState('');
  const [sort, setSort] = useState('updated');
  const [view, setView] = useState<'grid' | 'list'>(
    () => (localStorage.getItem('aw-library-view') as 'grid' | 'list') || 'list');
  const [listName, setListName] = useState('');
  const [listPublic, setListPublic] = useState(false);

  const myEntries = user ? db.library.filter((e) => e.userId === user.id) : [];
  const counts = (k: LibraryStatus) => myEntries.filter((e) => e.status === k).length;

  const entries = useMemo(() => {
    if (!user) return [];
    let list = myEntries.filter((e) => tab === 'all' || e.status === tab);
    list = list.filter((e) => {
      const c = db.comics.find((x) => x.id === e.comicId);
      if (!c) return false;
      if (type && c.type !== type) return false;
      if (q.trim() && !c.title.toLowerCase().includes(q.trim().toLowerCase()) && !c.titleFa.includes(q.trim())) return false;
      return true;
    });
    const title = (id: string) => db.comics.find((c) => c.id === id)?.title || '';
    return [...list].sort((a, b) => sort === 'alpha'
      ? title(a.comicId).localeCompare(title(b.comicId))
      : sort === 'added'
        ? +new Date(b.addedAt || b.updatedAt) - +new Date(a.addedAt || a.updatedAt)
        : +new Date(b.updatedAt) - +new Date(a.updatedAt));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [db, user, tab, q, type, sort]);

  const followed = user ? db.follows.filter((f) => f.userId === user.id)
    .map((f) => db.comics.find((c) => c.id === f.comicId)).filter(Boolean) as typeof db.comics : [];
  const myLists = user ? db.lists.filter((l) => l.userId === user.id) : [];

  const setViewPersist = (v: 'grid' | 'list') => { setView(v); localStorage.setItem('aw-library-view', v); };

  return (
    <RequireAuth>
      <div className="pt-8">
        <h1 className="page-title">{t('personalLibrary')} <span className="grad-text">AW</span></h1>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-6 pb-1">
          <button onClick={() => setTab('all')} className={`chip !px-4 min-h-11 ${tab === 'all' ? 'active' : ''}`}>
            {t('all')} · {myEntries.length}
          </button>
          {STATUS_TABS.map(({ key, labelKey }) => (
            <button key={key} onClick={() => setTab(key)} className={`chip !px-4 min-h-11 ${tab === key ? 'active' : ''}`}>
              {t(labelKey as never)} · {counts(key)}
            </button>
          ))}
          <button onClick={() => setTab('following')} className={`chip !px-4 min-h-11 ${tab === 'following' ? 'active' : ''}`}>
            {t('following')} · {followed.length}
          </button>
        </div>

        <div className="flex flex-wrap gap-2 mt-4">
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('searchLibrary')}
            className="field flex-1 min-w-[12rem]" />
          <FancySelect className="w-auto min-w-[8.5rem]" value={type} onChange={setType} ariaLabel={t('type')}
            options={[{ value: '', label: `${t('type')}: ${t('all')}` },
              { value: 'manhwa', label: t('manhwa') }, { value: 'manga', label: t('manga') }]} />
          <FancySelect className="w-auto min-w-[10rem]" value={sort} onChange={setSort} ariaLabel={t('sort')}
            options={[{ value: 'updated', label: t('recentlyUpdated') },
              { value: 'added', label: t('recentlyAdded') },
              { value: 'alpha', label: t('alphabetical') }]} />
          <div className="flex rounded-full border border-aw-purple/25 overflow-hidden">
            <button aria-label={t('list')} onClick={() => setViewPersist('list')}
              className={`min-w-11 min-h-11 grid place-items-center ${view === 'list' ? 'grad-btn text-white' : 'text-aw-muted'}`}>
              <List size={18} />
            </button>
            <button aria-label={t('grid')} onClick={() => setViewPersist('grid')}
              className={`min-w-11 min-h-11 grid place-items-center ${view === 'grid' ? 'grad-btn text-white' : 'text-aw-muted'}`}>
              <LayoutGrid size={18} />
            </button>
          </div>
        </div>

        {tab === 'following' ? (
          followed.length ? (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4 mt-6">
              {followed.map((c) => <ComicCard key={c.id} comic={c} />)}
            </div>
          ) : <div className="mt-8"><EmptyState title={t('emptyLibrary')} hint={t('emptyLibraryHint')} /></div>
        ) : entries.length ? (
          view === 'list' ? (
            <div className="space-y-3 mt-6">
              {entries.map((e) => (
                <LibraryRow key={e.comicId} comicId={e.comicId} status={e.status}
                  note={e.note} manualChapter={e.manualChapter} editable />
              ))}
            </div>
          ) : (
            <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4 mt-6">
              {entries.map((e) => {
                const c = db.comics.find((x) => x.id === e.comicId);
                return c ? <ComicCard key={e.comicId} comic={c} /> : null;
              })}
            </div>
          )
        ) : (
          <div className="mt-8 text-center">
            <EmptyState title={t('emptyLibrary')} hint={t('emptyLibraryHint')} />
            <Link to="/explore" className="inline-block mt-5 grad-btn text-white font-black px-7 min-h-11 py-3 rounded-full shadow-glow">
              {t('explore')}
            </Link>
          </div>
        )}

        <AddPreviouslyRead />

        <section id="collections" className="mt-14">
          <h2 className="text-2xl font-black">{t('collections')}</h2>
          <form className="flex flex-wrap gap-2 mt-4" onSubmit={(e) => {
            e.preventDefault();
            if (!user || !listName.trim()) return;
            const id = uid();
            update((d) => ({ ...d, lists: [...d.lists, { id, userId: user.id, name: listName.trim(), isPublic: listPublic, comicIds: [], createdAt: new Date().toISOString() }] }));
            void syncListCreate(id, user.id, listName.trim(), listPublic);
            setListName('');
          }}>
            <input value={listName} onChange={(e) => setListName(e.target.value)}
              placeholder={t('newList')} className="field !w-64" />
            <label className="flex items-center gap-1.5 text-sm text-aw-muted cursor-pointer min-h-11">
              <input type="checkbox" checked={listPublic} onChange={(e) => setListPublic(e.target.checked)} className="accent-purple-500" />
              {t('publicList')}
            </label>
            <button className="grad-btn text-white font-bold px-5 min-h-11 rounded-full flex items-center gap-1.5">
              <Plus size={16} />{t('create')}
            </button>
          </form>
          <div className="grid md:grid-cols-2 gap-4 mt-5">
            {myLists.map((list) => (
              <CollectionCard key={list.id} listId={list.id} />
            ))}
          </div>
          {!myLists.length && <p className="text-sm text-aw-muted mt-4">{t('emptyLibraryHint')}</p>}
          <span className="hidden">{lang}</span>
        </section>
      </div>
    </RequireAuth>
  );
}

async function syncListCreate(id: string, userId: string, name: string, isPublic: boolean) {
  const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
  if (!isSupabaseConfigured || !supabase) return;
  await supabase.from('reading_lists').insert({ id, user_id: userId, name, is_public: isPublic });
}

function CollectionCard({ listId }: { listId: string }) {
  const { t } = useI18n();
  const { db, update } = useStore();
  const list = db.lists.find((l) => l.id === listId);
  if (!list) return null;
  const remote = async (fn: (sb: NonNullable<Awaited<typeof import('../lib/supabase')>['supabase']>) => PromiseLike<unknown>) => {
    const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
    if (isSupabaseConfigured && supabase) await fn(supabase);
  };
  return (
    <div className="glass rounded-3xl p-5">
      <div className="flex items-center gap-2">
        <b className="text-lg truncate">{list.name}</b>
        <span className="text-xs text-aw-muted flex items-center gap-1 shrink-0">
          {list.isPublic ? <Globe size={12} /> : <Lock size={12} />}
          {t(list.isPublic ? 'publicList' : 'privateList')} · {list.comicIds.length}
        </span>
        <button className="ms-auto chip min-h-11" aria-label={t('rename')} onClick={() => {
          const name = prompt(t('rename'), list.name);
          if (!name?.trim()) return;
          update((d) => ({ ...d, lists: d.lists.map((l) => l.id === list.id ? { ...l, name: name.trim() } : l) }));
          void remote((sb) => sb.from('reading_lists').update({ name: name.trim() }).eq('id', list.id));
        }}>{t('rename')}</button>
        <button className="text-rose-300 min-w-11 min-h-11 grid place-items-center" aria-label={t('delete')}
          onClick={() => {
            if (!confirm(t('confirmRemove'))) return;
            update((d) => ({ ...d, lists: d.lists.filter((l) => l.id !== list.id) }));
            void remote((sb) => sb.from('reading_lists').delete().eq('id', list.id));
          }}>
          <Trash2 size={16} />
        </button>
      </div>
      <div className="flex gap-2 mt-3 overflow-x-auto no-scrollbar">
        {list.comicIds.map((id) => {
          const c = db.comics.find((x) => x.id === id);
          return c ? (
            <span key={id} className="relative shrink-0 group">
              <Link to={`/comic/${c.slug}`}><Cover comic={c} className="w-16 h-24 rounded-xl" /></Link>
              <button aria-label={t('remove')} className="absolute -top-1.5 -end-1.5 w-6 h-6 grid place-items-center rounded-full bg-rose-500 text-white text-xs"
                onClick={() => {
                  update((d) => ({ ...d, lists: d.lists.map((l) => l.id === list.id ? { ...l, comicIds: l.comicIds.filter((x) => x !== id) } : l) }));
                  void remote((sb) => sb.from('reading_list_items').delete().eq('list_id', list.id).eq('comic_id', id));
                }}>✕</button>
            </span>
          ) : null;
        })}
        {!list.comicIds.length && <p className="text-sm text-aw-muted">{t('emptyLibraryHint')}</p>}
      </div>
      <AddToList listId={list.id} />
    </div>
  );
}

function AddToList({ listId }: { listId: string }) {
  const { t } = useI18n();
  const { db, update } = useStore();
  const [comicId, setComicId] = useState('');
  return (
    <form className="flex gap-2 mt-4" onSubmit={async (e) => {
      e.preventDefault();
      if (!comicId) return;
      update((d) => ({
        ...d,
        lists: d.lists.map((l) => l.id === listId && !l.comicIds.includes(comicId)
          ? { ...l, comicIds: [...l.comicIds, comicId] } : l),
      }));
      const { supabase, isSupabaseConfigured } = await import('../lib/supabase');
      if (isSupabaseConfigured && supabase)
        await supabase.from('reading_list_items').upsert({ list_id: listId, comic_id: comicId });
      setComicId('');
    }}>
      <FancySelect className="flex-1" value={comicId} onChange={setComicId} ariaLabel={t('comics')}
        options={[{ value: '', label: `${t('comics')}…` }, ...db.comics.filter((c) => c.published).map((c) => ({ value: c.id, label: c.title }))]} />
      <button className="chip !px-4 min-h-11"><Plus size={14} />{t('create')}</button>
    </form>
  );
}

export function StatisticsPage() {
  const { t, lang } = useI18n();
  const { db, user } = useStore();
  if (!user) return <RequireAuth><div /></RequireAuth>;
  const entries = db.library.filter((e) => e.userId === user.id);
  const chaptersRead = new Set(db.history.filter((h) => h.userId === user.id).map((h) => h.chapterId)).size;
  const genreCounts = new Map<string, number>();
  for (const e of entries) {
    db.comics.find((c) => c.id === e.comicId)?.genres.forEach((g) =>
      genreCounts.set(g, (genreCounts.get(g) || 0) + 1));
  }
  const topGenres = [...genreCounts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  const maxGenre = topGenres[0]?.[1] || 1;
  const recent = db.history.filter((h) => h.userId === user.id)
    .sort((a, b) => +new Date(b.at) - +new Date(a.at)).slice(0, 8);
  const cards = [
    { n: entries.length, label: t('totalInLibrary') },
    { n: entries.filter((e) => e.status === 'reading').length, label: t('currentlyReading') },
    { n: entries.filter((e) => e.status === 'completed').length, label: t('completed') },
    { n: chaptersRead, label: t('chaptersRead') },
  ];
  return (
    <div className="pt-8 max-w-3xl">
      <h1 className="page-title">{t('stats')} <span className="grad-text">AW</span></h1>
      <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-7">
        {cards.map((c) => (
          <div key={c.label} className="bg-aw-surface/70 rounded-3xl px-4 py-5 text-center">
            <div className="text-3xl font-black grad-text">{c.n}</div>
            <div className="text-xs text-aw-muted font-bold mt-1">{c.label}</div>
          </div>
        ))}
      </div>
      <section className="glass rounded-3xl p-5 mt-6">
        <h2 className="font-black text-lg mb-4">{t('byStatus')}</h2>
        <div className="space-y-3">
          {STATUS_TABS.map(({ key, labelKey }) => {
            const n = entries.filter((e) => e.status === key).length;
            return (
              <div key={key}>
                <div className="flex justify-between text-sm font-bold">
                  <span>{t(labelKey as never)}</span><span>{n}</span>
                </div>
                <div className="h-2 rounded-full bg-aw-surface mt-1 overflow-hidden">
                  <div className="h-full grad-btn" style={{ width: `${entries.length ? (n / entries.length) * 100 : 0}%` }} />
                </div>
              </div>
            );
          })}
        </div>
      </section>
      {topGenres.length > 0 && (
        <section className="glass rounded-3xl p-5 mt-6">
          <h2 className="font-black text-lg mb-4">{t('mostReadGenres')}</h2>
          <div className="space-y-3">
            {topGenres.map(([g, n]) => (
              <div key={g}>
                <div className="flex justify-between text-sm font-bold">
                  <span>{lang === 'fa' ? GENRE_FA[g] || g : g}</span><span>{n}</span>
                </div>
                <div className="h-2 rounded-full bg-aw-surface mt-1 overflow-hidden">
                  <div className="h-full grad-btn" style={{ width: `${(n / maxGenre) * 100}%` }} />
                </div>
              </div>
            ))}
          </div>
        </section>
      )}
      {recent.length > 0 && (
        <section className="mt-6">
          <h2 className="font-black text-lg mb-3">{t('recentActivity')}</h2>
          <div className="space-y-2">
            {recent.map((h) => {
              const c = db.comics.find((x) => x.id === h.comicId);
              const ch = db.chapters.find((x) => x.id === h.chapterId);
              if (!c) return null;
              return (
                <Link key={h.id} to={`/comic/${c.slug}`} className="glass rounded-2xl p-3 flex items-center gap-3 hover:border-aw-purple/50 transition">
                  <Cover comic={c} className="w-10 h-14 rounded-lg shrink-0" />
                  <div className="min-w-0">
                    <div className="font-bold truncate">{lang === 'fa' ? c.titleFa : c.title}</div>
                    <div className="text-xs text-aw-muted">
                      {ch ? `${t('chapter')} ${ch.number} · ` : ''}{new Date(h.at).toLocaleString(lang === 'fa' ? 'fa-IR' : 'en-US')}
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        </section>
      )}
    </div>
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
          <h1 className="page-title">{t('history')} <span className="grad-text">AW</span></h1>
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
          <h1 className="page-title">{t('notifications')} <span className="grad-text">AW</span></h1>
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
  const [tab, setTab] = useState<LibraryStatus>('reading');
  const [copied, setCopied] = useState(false);
  const profile = db.users.find((u) => u.username.toLowerCase() === (username || '').toLowerCase());
  if (!profile) return <div className="pt-16"><EmptyState title={t('notFound')} /></div>;
  const isSelf = user?.id === profile.id;
  const isPrivate = profile.isPublic === false && !isSelf;
  const entries = db.library.filter((e) => e.userId === profile.id);
  const tabEntries = entries.filter((e) => e.status === tab)
    .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
  const publicLists = db.lists.filter((l) => l.userId === profile.id && (l.isPublic || isSelf));
  const year = new Date(profile.createdAt).getFullYear();
  const stats = [
    { n: entries.filter((e) => e.status === 'reading').length, label: t('reading') },
    { n: entries.filter((e) => e.status === 'completed').length, label: t('completed') },
    { n: entries.length, label: t('totalInLibrary') },
  ];
  const features = [
    { to: '/library', icon: Library, label: t('library') },
    { to: '/settings', icon: UserPen, label: t('editProfile') },
    { to: '/library#collections', icon: Bookmark, label: t('collections') },
    { to: '/statistics', icon: ChartColumn, label: t('stats') },
    { to: '/library?tab=favorite', icon: Heart, label: t('favorite') },
    { to: '/settings', icon: ShieldCheck, label: t('privacy') },
  ];

  return (
    <div className="pt-6 sm:pt-8 max-w-4xl mx-auto w-full">
      <div className="glass rounded-[2rem] overflow-hidden shadow-card">
        {profile.bannerUrl
          ? (
            <div className="relative group" title={lang === 'fa' ? 'سایز پیشنهادی بنر: ۱۲۰۰×۴۰۰ پیکسل' : 'Recommended banner size: 1200×400 px'}>
              <img src={profile.bannerUrl} alt="" className="w-full h-32 sm:h-44 object-cover" />
              <span className="absolute bottom-2 end-2 text-[11px] font-black px-2.5 py-1 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 transition pointer-events-none">
                {lang === 'fa' ? 'سایز بنر: ۱۲۰۰×۴۰۰' : 'Banner size: 1200×400'}
              </span>
            </div>
          )
          : <div className="h-20 sm:h-28" style={{ background: `linear-gradient(120deg, hsl(${profile.avatarHue} 80% 30%), #181329 60%, hsl(${(profile.avatarHue + 70) % 360} 80% 32%))` }} />}
        <div className="px-5 sm:px-7 pb-5 sm:pb-7">
          <div className="flex items-start gap-4">
            <span className="rounded-full ring-4 ring-aw-bg2 shrink-0 -mt-10 sm:-mt-12 relative z-10 bg-aw-bg2">
              <Avatar user={profile} size={84} />
            </span>
            <div className="flex-1 min-w-0 pt-3 sm:pt-4">
              <h1 className="text-2xl sm:text-3xl font-black flex items-center gap-2 truncate">
                {profile.displayName}
                {profile.role === 'owner' && <Crown className="text-amber-300 shrink-0" size={22} />}
              </h1>
              <p className="text-sm text-aw-muted truncate">@{profile.username} · {t('member')}</p>
              <p className="text-xs text-aw-muted">{t('memberSince')} {year}</p>
            </div>
            {(profile.role === 'owner' || profile.role === 'admin') && (
              <span className="shrink-0 mt-4 text-[11px] font-black px-2.5 py-1 rounded-full grad-btn text-white">{t('proMember')}</span>
            )}
          </div>
          {profile.bio && <p className="mt-4 leading-relaxed">{profile.bio}</p>}
          {profile.favoriteGenres.length > 0 && (
            <div className="flex flex-wrap gap-1.5 mt-3">
              {profile.favoriteGenres.map((g) => (
                <Link key={g} to={`/explore?genre=${encodeURIComponent(g)}`} className="chip min-h-9">
                  {lang === 'fa' ? GENRE_FA[g] || g : g}
                </Link>
              ))}
            </div>
          )}
          <div className="flex flex-wrap gap-2 mt-5">
            {isSelf && (
              <Link to="/settings" className="grad-btn text-white font-black px-6 min-h-11 inline-flex items-center gap-2 rounded-full shadow-glow">
                <UserPen size={16} />{t('editProfile')}
              </Link>
            )}
            <button className="chip !px-5 min-h-11" onClick={async () => {
              try { await navigator.clipboard.writeText(window.location.href); setCopied(true); setTimeout(() => setCopied(false), 2000); } catch { /* clipboard blocked */ }
            }}>
              <Share2 size={15} />{copied ? t('copied') : t('shareProfile')}
            </button>
            <span className="chip !px-4 min-h-11">
              {profile.isPublic === false ? <Lock size={14} /> : <Globe size={14} />}
              {t(profile.isPublic === false ? 'privateProfile' : 'publicProfile')}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2.5 sm:gap-3 mt-6 text-center">
            {stats.map((s) => (
              <div key={s.label} className="bg-aw-surface/70 rounded-2xl px-2 py-4">
                <div className="text-2xl sm:text-3xl font-black">{isPrivate ? '—' : s.n}</div>
                <div className="text-[11px] sm:text-xs text-aw-muted font-bold mt-0.5">{s.label}</div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {isPrivate ? (
        <div className="mt-10 text-center">
          <Lock className="mx-auto text-aw-purple" size={36} />
          <p className="font-black mt-3">{t('privateProfile')}</p>
          <p className="text-sm text-aw-muted mt-1">{t('privateProfileHint')}</p>
        </div>
      ) : (
        <>
          <section className="mt-10">
            <h2 className="text-xl sm:text-2xl font-black">{t('personalLibrary')}</h2>
            <div className="flex gap-1.5 overflow-x-auto no-scrollbar mt-4 pb-1">
              {STATUS_TABS.map(({ key, labelKey }) => (
                <button key={key} onClick={() => setTab(key)}
                  className={`chip !px-4 min-h-11 ${tab === key ? 'active' : ''}`}>
                  {t(labelKey as never)} · {entries.filter((e) => e.status === key).length}
                </button>
              ))}
            </div>
            {tabEntries.length ? (
              <div className="space-y-3 mt-5">
                {tabEntries.map((e) => (
                  <LibraryRow key={e.comicId} comicId={e.comicId} status={e.status}
                    note={isSelf ? e.note : undefined} manualChapter={e.manualChapter} editable={isSelf} />
                ))}
              </div>
            ) : (
              <div className="mt-6 text-center">
                <EmptyState title={t('emptyLibrary')} hint={t('emptyLibraryHint')} />
                {isSelf && (
                  <Link to="/explore" className="inline-block mt-5 grad-btn text-white font-black px-7 min-h-11 py-3 rounded-full shadow-glow">
                    {t('explore')}
                  </Link>
                )}
              </div>
            )}
          </section>

          {isSelf && (
            <section className="mt-12">
              <h2 className="text-xl sm:text-2xl font-black flex items-center gap-2">
                <SlidersHorizontal className="text-aw-purple" size={20} />{t('personalFeatures')}
              </h2>
              <div className="grid grid-cols-2 gap-3 mt-5">
                {features.map(({ to, icon: Icon, label }) => (
                  <Link key={label} to={to}
                    className="glass rounded-3xl p-5 min-h-[6.5rem] flex flex-col justify-between hover:border-aw-purple/60 transition card-hover">
                    <Icon className="text-aw-purple" size={22} />
                    <b className="mt-4">{label}</b>
                  </Link>
                ))}
              </div>
            </section>
          )}

          {publicLists.length > 0 && (
            <section className="mt-12">
              <h2 className="text-xl sm:text-2xl font-black">{t('collections')}</h2>
              <div className="grid md:grid-cols-2 gap-4 mt-5">
                {publicLists.map((list) => (
                  <div key={list.id} className="glass rounded-3xl p-5">
                    <b>{list.name}</b>
                    <span className="text-xs text-aw-muted ms-2">{list.comicIds.length} {t('comics')}</span>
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
        </>
      )}
    </div>
  );
}


function ImageCropper({ src, kind, lang, onCancel, onConfirm }: {
  src: string; kind: 'avatarUrl' | 'bannerUrl'; lang: string;
  onCancel: () => void; onConfirm: (dataUrl: string) => void;
}) {
  const isAvatar = kind === 'avatarUrl';
  const aspect = isAvatar ? 1 : 3;
  const frameW = isAvatar ? 260 : 340;
  const frameH = frameW / aspect;
  const [zoom, setZoom] = useState(1);
  const [pos, setPos] = useState({ x: 0, y: 0 });
  const [nat, setNat] = useState({ w: 0, h: 0 });
  const drag = useRef<{ px: number; py: number; x: number; y: number } | null>(null);
  const pointers = useRef(new Map<number, { x: number; y: number }>());
  const pinch = useRef<{ dist: number; zoom: number } | null>(null);
  const applyZoom = (z: number) => {
    const nz = Math.min(4, Math.max(1, z));
    setZoom(nz); setPos((p) => clamp(p.x, p.y, nz));
  };
  const baseScale = nat.w ? Math.max(frameW / nat.w, frameH / nat.h) : 1;
  const scale = baseScale * zoom;
  const dispW = nat.w * scale, dispH = nat.h * scale;
  const clamp = (x: number, y: number, z = zoom) => {
    const sc = baseScale * z;
    const mx = Math.max(0, (nat.w * sc - frameW) / 2);
    const my = Math.max(0, (nat.h * sc - frameH) / 2);
    return { x: Math.min(mx, Math.max(-mx, x)), y: Math.min(my, Math.max(-my, y)) };
  };
  const confirm = () => {
    const outW = isAvatar ? 512 : 1200, outH = isAvatar ? 512 : 400;
    const canvas = document.createElement('canvas');
    canvas.width = outW; canvas.height = outH;
    const ctx = canvas.getContext('2d'); if (!ctx) return;
    const img = new Image();
    img.onload = () => {
      const srcW = frameW / scale, srcH = frameH / scale;
      const srcX = nat.w / 2 - srcW / 2 - pos.x / scale;
      const srcY = nat.h / 2 - srcH / 2 - pos.y / scale;
      ctx.drawImage(img, srcX, srcY, srcW, srcH, 0, 0, outW, outH);
      onConfirm(canvas.toDataURL('image/webp', 0.88));
    };
    img.src = src;
  };
  return (
    <div className="fixed inset-0 z-[90] bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-3"
      onClick={onCancel}>
      <div className="glass rounded-[2rem] p-5 w-full max-w-md shadow-card" onClick={(e) => e.stopPropagation()}
        style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
        <h3 className="font-black text-lg text-center">
          {isAvatar
            ? (lang === 'fa' ? 'تنظیم عکس پروفایل' : 'Adjust profile picture')
            : (lang === 'fa' ? 'تنظیم بنر پروفایل' : 'Adjust profile banner')}
        </h3>
        <p className="text-xs text-aw-muted text-center mt-1">
          {lang === 'fa' ? 'عکس را بکش تا داخل کادر درست قرار بگیرد' : 'Drag the image to position it inside the frame'}
        </p>
        <div className="relative mx-auto mt-4 overflow-hidden bg-black/60 touch-none select-none cursor-grab active:cursor-grabbing"
          style={{ width: frameW, height: frameH, maxWidth: '100%', borderRadius: isAvatar ? '50%' : 16 }}
          onWheel={(e) => { e.preventDefault(); applyZoom(zoom * (e.deltaY < 0 ? 1.08 : 0.92)); }}
          onPointerDown={(e) => {
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            (e.currentTarget as HTMLElement).setPointerCapture(e.pointerId);
            if (pointers.current.size === 2) {
              const [a, b] = [...pointers.current.values()];
              pinch.current = { dist: Math.hypot(a.x - b.x, a.y - b.y), zoom };
              drag.current = null;
            } else drag.current = { px: e.clientX, py: e.clientY, x: pos.x, y: pos.y };
          }}
          onPointerMove={(e) => {
            if (!pointers.current.has(e.pointerId)) return;
            pointers.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
            if (pointers.current.size === 2 && pinch.current) {
              const [a, b] = [...pointers.current.values()];
              applyZoom(pinch.current.zoom * (Math.hypot(a.x - b.x, a.y - b.y) / pinch.current.dist));
            } else if (drag.current) setPos(clamp(drag.current.x + e.clientX - drag.current.px, drag.current.y + e.clientY - drag.current.py));
          }}
          onPointerUp={(e) => { pointers.current.delete(e.pointerId); drag.current = null; pinch.current = null; }}
          onPointerCancel={(e) => { pointers.current.delete(e.pointerId); drag.current = null; pinch.current = null; }}>
          <img src={src} alt="" draggable={false}
            onLoad={(e) => setNat({ w: e.currentTarget.naturalWidth, h: e.currentTarget.naturalHeight })}
            className="absolute pointer-events-none"
            style={{ width: dispW || 'auto', height: dispH || 'auto', left: '50%', top: '50%',
              transform: `translate(calc(-50% + ${pos.x}px), calc(-50% + ${pos.y}px))` }} />
          <div className="absolute inset-0 pointer-events-none border-2 border-aw-purple/80"
            style={{ borderRadius: isAvatar ? '50%' : 16 }} />
        </div>
        <div className="flex items-center justify-center gap-3 mt-5">
          <button type="button" aria-label="Zoom out" onClick={() => applyZoom(zoom / 1.2)}
            className="chip !px-4 min-h-11 text-lg font-black">−</button>
          <span className="text-sm font-black text-aw-muted">{lang === 'fa' ? 'زوم' : 'Zoom'} {Math.round(zoom * 100)}٪</span>
          <button type="button" aria-label="Zoom in" onClick={() => applyZoom(zoom * 1.2)}
            className="chip !px-4 min-h-11 text-lg font-black">+</button>
        </div>
        <p className="text-[11px] text-aw-muted text-center mt-2">
          {lang === 'fa' ? 'با دو انگشت روی عکس هم می‌توانی زوم کنی' : 'Pinch the image to zoom'}
        </p>
        <div className="flex gap-2 mt-5">
          <button onClick={confirm} disabled={!nat.w}
            className="grad-btn text-white font-black flex-1 min-h-11 rounded-full shadow-glow disabled:opacity-50">
            {lang === 'fa' ? 'تأیید و آپلود' : 'Confirm & upload'}
          </button>
          <button onClick={onCancel} className="chip !px-6 min-h-11 font-black">
            {lang === 'fa' ? 'لغو' : 'Cancel'}
          </button>
        </div>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { t, lang, setLang } = useI18n();
  const { user, update, demo, demoLoginAs, prefs, setPrefs, resetDemo, saveProfile, deleteProfile } = useStore();
  const [displayName, setDisplayName] = useState(user?.displayName || '');
  const [bio, setBio] = useState(user?.bio || '');
  const [saved, setSaved] = useState(false);
  const [accent, setAccent] = useState(localStorage.getItem('aw-accent') || '#a855f7');
  const [largeText, setLargeText] = useState(localStorage.getItem('aw-large-text') === '1');
  const [chapterAlerts, setChapterAlerts] = useState(localStorage.getItem('aw-chapter-alerts') !== '0');
  const [crop, setCrop] = useState<{ kind: 'avatarUrl' | 'bannerUrl'; src: string } | null>(null);

  if (!user) return <RequireAuth><div /></RequireAuth>;

  const saveProfileLocal = () => {
    void saveProfile({ displayName: displayName.trim() || user.displayName, bio });
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };
  const uploadImage = (kind: 'avatarUrl' | 'bannerUrl') => (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !file.type.startsWith('image/') || file.size > 2_500_000) return;
    const reader = new FileReader();
    reader.onload = () => setCrop({ kind, src: String(reader.result) });
    reader.readAsDataURL(file);
    e.target.value = '';
  };

  const toggleGenre = (g: string) => {
    const next = user.favoriteGenres.includes(g)
      ? user.favoriteGenres.filter((x) => x !== g) : [...user.favoriteGenres, g];
    void saveProfile({ favoriteGenres: next });
  };

  return (
    <div className="pt-8 max-w-3xl space-y-6">
      <h1 className="page-title">{t('settings')} <span className="grad-text">AW</span></h1>

      <section className="glass rounded-3xl p-6 space-y-4">
        <h2 className="font-black text-lg">{t('account')}</h2>
        <div className="flex items-center gap-4">
          <Avatar user={user} size={56} />
          <div>
            <b>{user.displayName}</b>
            <div className="text-sm text-aw-muted">@{user.username} · {user.email} · {user.role}</div>
          </div>
        </div>
        <div className="flex flex-wrap gap-2">
          <label className="chip !px-4 min-h-11 cursor-pointer">
            {t('uploadAvatar')}
            <input type="file" accept="image/*" className="hidden" onChange={uploadImage('avatarUrl')} />
          </label>
          <label className="chip !px-4 min-h-11 cursor-pointer">
            {t('uploadBanner')}
            <input type="file" accept="image/*" className="hidden" onChange={uploadImage('bannerUrl')} />
          </label>
          {user.avatarUrl && (
            <button className="chip !px-4 min-h-11 !text-rose-300 !border-rose-400/40 font-bold"
              onClick={() => { if (confirm(lang === 'fa' ? 'عکس پروفایل حذف شود؟' : 'Delete profile picture?')) void saveProfile({ avatarUrl: '' }); }}>
              <Trash2 size={15} />{lang === 'fa' ? 'حذف عکس پروفایل' : 'Delete picture'}
            </button>
          )}
          {user.bannerUrl && (
            <button className="chip !px-4 min-h-11 !text-rose-300 !border-rose-400/40 font-bold"
              onClick={() => { if (confirm(lang === 'fa' ? 'بنر پروفایل حذف شود؟' : 'Delete profile banner?')) void saveProfile({ bannerUrl: '' }); }}>
              <Trash2 size={15} />{lang === 'fa' ? 'حذف بنر' : 'Delete banner'}
            </button>
          )}
        </div>
        {crop && (
          <ImageCropper src={crop.src} kind={crop.kind} lang={lang}
            onCancel={() => setCrop(null)}
            onConfirm={(dataUrl) => { void saveProfile({ [crop.kind]: dataUrl }); setCrop(null); }} />
        )}
        <p className="text-xs text-aw-muted">
          {lang === 'fa'
            ? 'سایز پیشنهادی بنر: ۱۲۰۰×۴۰۰ پیکسل (نسبت ۳ به ۱) تا قشنگ و بدون برش دیده شود.'
            : 'Recommended banner size: 1200×400 px (3:1) for a clean, uncropped look.'}
        </p>
        {user.bannerUrl && (
          <div className="relative group" title={lang === 'fa' ? 'سایز پیشنهادی بنر: ۱۲۰۰×۴۰۰ پیکسل' : 'Recommended banner size: 1200×400 px'}>
            <img src={user.bannerUrl} alt="" className="w-full h-28 object-cover rounded-2xl" />
            <span className="absolute bottom-2 end-2 text-[11px] font-black px-2.5 py-1 rounded-full bg-black/70 text-white opacity-0 group-hover:opacity-100 transition pointer-events-none">
              {lang === 'fa' ? 'سایز بنر: ۱۲۰۰×۴۰۰' : 'Banner size: 1200×400'}
            </span>
          </div>
        )}
        <div className="flex items-center gap-3 flex-wrap">
          <span className="text-sm font-bold text-aw-muted">{t('privacy')}</span>
          <button className={`chip min-h-11 ${user.isPublic !== false ? 'active' : ''}`}
            onClick={() => void saveProfile({ isPublic: true })}>{t('publicProfile')}</button>
          <button className={`chip min-h-11 ${user.isPublic === false ? 'active' : ''}`}
            onClick={() => void saveProfile({ isPublic: false })}>{t('privateProfile')}</button>
        </div>
        <p className="text-xs text-aw-muted">{t('privateProfileHint')}</p>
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
        <button onClick={saveProfileLocal} className="grad-btn text-white font-bold px-6 min-h-11 rounded-full">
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

      <section className="glass rounded-3xl p-6 space-y-3 border-rose-500/40">
        <h2 className="font-black text-lg text-rose-300">{lang === 'fa' ? 'حذف پروفایل' : 'Delete profile'}</h2>
        <p className="text-sm text-aw-muted">{lang === 'fa'
          ? 'با حذف پروفایل، کتابخانه، پیشرفت خواندن، کالکشن‌ها و همه‌ی داده‌هایت برای همیشه پاک می‌شود و قابل برگشت نیست.'
          : 'Deleting your profile permanently removes your library, reading progress, collections and all your data. This cannot be undone.'}</p>
        <button className="chip !px-5 !py-2.5 !text-rose-300 !border-rose-400/50 font-black"
          onClick={async () => {
            const typed = prompt(lang === 'fa'
              ? `برای تأیید، یوزرنیمت (${user.username}) را بنویس:`
              : `Type your username (${user.username}) to confirm:`);
            if (typed !== user.username) return;
            const ok = await deleteProfile();
            if (!ok) alert(lang === 'fa'
              ? 'حذف انجام نشد؛ اول مایگریشن 0003 را در سوپابیس اجرا کن.'
              : 'Delete failed; run migration 0003 in Supabase first.');
          }}>
          {lang === 'fa' ? '🗑 حذف پروفایل من' : '🗑 Delete my profile'}
        </button>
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
            <h1 className="page-title">{t('community')} <span className="grad-text">AW</span></h1>
            <p className="text-aw-muted text-sm mt-1">{t('aboutText')}</p>
          </div>
        </div>
        <h2 className="text-lg font-black mt-6 mb-4">{t('communityTitle')}</h2>
        <CommentThread comicId={null} />
      </div>
      <aside>
        <h2 className="text-lg font-black mb-4">{t('trending')}</h2>
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-2 gap-3">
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
    <div className="pt-6 sm:pt-12 max-w-md mx-auto w-full">
      <div className="text-center mb-7">
        <img src={AW_LOGO} alt="ANIME WORLD official mascot" className="w-24 h-24 sm:w-32 sm:h-32 rounded-[1.8rem] object-contain bg-black mx-auto shadow-glow border border-aw-purple/40" />
        <h1 className="text-2xl font-black mt-5">{mode === 'login' ? t('welcomeBack') : t('joinAw')}</h1>
        <p className="text-aw-muted text-sm mt-1">{t('slogan')}</p>
      </div>
      <form onSubmit={submit} className="glass rounded-[2rem] p-5 sm:p-7 space-y-4 shadow-card">
        <div className="grid grid-cols-2 gap-1.5 bg-aw-bg2 rounded-full p-1">
          {(['login', 'register'] as const).map((m) => (
            <button key={m} type="button" onClick={() => setMode(m)}
              className={`min-h-11 py-2.5 rounded-full font-bold text-sm transition ${mode === m ? 'grad-btn text-white' : 'text-aw-muted'}`}>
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

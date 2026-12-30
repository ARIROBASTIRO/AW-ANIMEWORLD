import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { LayoutGrid, List, Search, X } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { GENRES, GENRE_FA, type Comic, type ComicStatus, type ComicType } from '../lib/types';
import { ComicCard, Cover, EmptyState, FancySelect, StatusBadge } from '../components/ui';

const PAGE_SIZE = 24;

export default function Explore({ fixedType, preset }: {
  fixedType?: ComicType;
  preset?: 'latest' | 'trending';
}) {
  const { t, lang } = useI18n();
  const { db } = useStore();
  const [params, setParams] = useSearchParams();
  const [view, setView] = useState<'grid' | 'list'>('grid');
  const [page, setPage] = useState(1);

  const q = params.get('q') || '';
  const type = fixedType || (params.get('type') as ComicType | null) || '';
  const status = (params.get('status') as ComicStatus | null) || '';
  const genres = (params.get('genre') || '').split(',').filter(Boolean);
  const toggleGenre = (g: string) =>
    setParam('genre', (genres.includes(g) ? genres.filter((x) => x !== g) : [...genres, g]).join(','));
  const sort = params.get('sort') || (preset === 'trending' ? 'popular' : preset === 'latest' ? 'updated' : 'popular');

  const setParam = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value); else next.delete(key);
    setParams(next, { replace: true });
    setPage(1);
  };

  const results = useMemo(() => {
    const needle = q.trim().toLowerCase();
    let list = db.comics.filter((c) => c.published);
    if (type) list = list.filter((c) => c.type === type);
    if (status) list = list.filter((c) => c.status === status);
    if (genres.length) list = list.filter((c) => genres.every((g) => c.genres.includes(g)));
    if (needle) list = list.filter((c) =>
      c.title.toLowerCase().includes(needle) || c.titleFa.includes(q.trim()) ||
      c.description.toLowerCase().includes(needle) ||
      c.author.toLowerCase().includes(needle) || c.artist.toLowerCase().includes(needle) ||
      c.genres.some((g) => g.toLowerCase().includes(needle)) ||
      c.tags.some((tag) => tag.toLowerCase().includes(needle)) ||
      c.altTitles.some((a) => a.toLowerCase().includes(needle)));
    const sorters: Record<string, (a: Comic, b: Comic) => number> = {
      popular: (a, b) => b.views - a.views,
      rated: (a, b) => b.rating - a.rating,
      updated: (a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt),
      newest: (a, b) => +new Date(b.createdAt) - +new Date(a.createdAt),
      alpha: (a, b) => a.title.localeCompare(b.title),
    };
    return [...list].sort(sorters[sort] || sorters.popular);
  }, [db.comics, q, type, status, genres.join(','), sort]);

  const pages = Math.max(1, Math.ceil(results.length / PAGE_SIZE));
  const pageItems = results.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
  const heading = fixedType ? t(fixedType) : preset === 'latest' ? t('latest') : preset === 'trending' ? t('trending') : t('explore');
  const activeFilters = [
    ...genres.map((g) => ({ key: `genre:${g}`, label: lang === 'fa' ? GENRE_FA[g] || g : g })),
    status && { key: 'status', label: t(status) },
    !fixedType && type && { key: 'type', label: t(type as ComicType) },
    q && { key: 'q', label: q },
  ].filter(Boolean) as { key: string; label: string }[];

  return (
    <div className="pt-5 sm:pt-8 min-w-0">
      <h1 className="page-title">{heading} <span className="grad-text">AW</span></h1>

      <div className="glass rounded-3xl p-3 sm:p-4 mt-4 sm:mt-6 space-y-3 sm:space-y-4">
        <div className="grid grid-cols-2 lg:flex lg:flex-wrap gap-2.5 sm:gap-3 items-center">
          <label className="col-span-2 lg:col-span-1 flex items-center gap-2 flex-1 min-w-0 field !py-2.5">
            <Search size={17} className="text-aw-muted shrink-0" />
            <input value={q} onChange={(e) => setParam('q', e.target.value)}
              placeholder={t('searchHint')} className="bg-transparent flex-1 min-w-0 border-0 text-base sm:text-sm" style={{ boxShadow: 'none' }} />
          </label>
          {!fixedType && (
            <FancySelect className="w-full lg:w-auto lg:min-w-[9rem]" value={type} onChange={(v) => setParam('type', v)} ariaLabel={t('type')}
              options={[{ value: '', label: `${t('type')}: ${t('all')}` }, { value: 'manhwa', label: t('manhwa') }, { value: 'manga', label: t('manga') }]} />
          )}
          <FancySelect className="w-full lg:w-auto lg:min-w-[9rem]" value={status} onChange={(v) => setParam('status', v)} ariaLabel={t('status')}
            options={[{ value: '', label: `${t('status')}: ${t('all')}` }, { value: 'ongoing', label: t('ongoing') }, { value: 'completed', label: t('completed') }, { value: 'hiatus', label: t('hiatus') }]} />
          <FancySelect className="w-full lg:w-auto lg:min-w-[10rem]" value={sort} onChange={(v) => setParam('sort', v)} ariaLabel={t('sort')}
            options={[{ value: 'popular', label: t('mostPopular') }, { value: 'updated', label: t('recentlyUpdated') }, { value: 'newest', label: t('newest') }, { value: 'rated', label: t('highestRated') }, { value: 'alpha', label: t('alphabetical') }]} />
          <div className="flex justify-self-end rounded-full border border-aw-purple/25 overflow-hidden">
            <button onClick={() => setView('grid')} aria-label={t('grid')}
              className={`grid place-items-center min-w-11 min-h-11 ${view === 'grid' ? 'grad-btn text-white' : 'text-aw-muted'}`}><LayoutGrid size={16} /></button>
            <button onClick={() => setView('list')} aria-label={t('list')}
              className={`grid place-items-center min-w-11 min-h-11 ${view === 'list' ? 'grad-btn text-white' : 'text-aw-muted'}`}><List size={16} /></button>
          </div>
        </div>
        <div className="flex gap-1.5 overflow-x-auto no-scrollbar pb-1 -mx-1 px-1 snap-x">
          <button className={`chip ${genres.length === 0 ? 'active' : ''}`} onClick={() => setParam('genre', '')}>{t('all')}</button>
          {GENRES.map((g) => (
            <button key={g} className={`chip ${genres.includes(g) ? 'active' : ''}`} onClick={() => toggleGenre(g)}>
              {lang === 'fa' ? GENRE_FA[g] : g}
            </button>
          ))}
        </div>
        {activeFilters.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5">
            {activeFilters.map((f) => (
              <button key={f.key} className="chip active" onClick={() => f.key.startsWith('genre:') ? toggleGenre(f.key.slice(6)) : setParam(f.key, '')}>
                {f.label}<X size={12} />
              </button>
            ))}
            <button className="chip" onClick={() => { setParams({}, { replace: true }); setPage(1); }}>{t('clearAll')}</button>
          </div>
        )}
      </div>

      <p className="text-aw-muted text-sm mt-5">{results.length} {t('results')}</p>

      {pageItems.length === 0 ? (
        <div className="mt-6"><EmptyState title={t('noResults')} hint={t('noResultsHint')} /></div>
      ) : view === 'grid' ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6 gap-3 sm:gap-4 mt-4">
          {pageItems.map((c) => <ComicCard key={c.id} comic={c} />)}
        </div>
      ) : (
        <div className="space-y-3 mt-4">
          {pageItems.map((c) => (
            <Link key={c.id} to={`/comic/${c.slug}`} className="glass rounded-2xl p-3 flex gap-4 hover:border-aw-purple/50 transition">
              <Cover comic={c} className="w-16 h-24 rounded-xl shrink-0" />
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span className="font-black">{lang === 'fa' ? c.titleFa : c.title}</span>
                  <StatusBadge status={c.status} />
                </div>
                <p className="text-sm text-aw-muted line-clamp-2 mt-1">{lang === 'fa' ? c.descriptionFa : c.description}</p>
                <p className="text-xs text-aw-muted mt-1.5 uppercase">{c.type} · {c.author} · ★ {c.rating.toFixed(1)}</p>
              </div>
            </Link>
          ))}
        </div>
      )}

      {pages > 1 && (
        <div className="flex flex-wrap justify-center gap-1.5 mt-10">
          {Array.from({ length: pages }, (_, i) => i + 1).map((p) => (
            <button key={p} onClick={() => setPage(p)} className={`chip ${p === page ? 'active' : ''}`}>{p}</button>
          ))}
        </div>
      )}
    </div>
  );
}

export function GenresPage() {
  const { t, lang } = useI18n();
  const { db } = useStore();
  return (
    <div className="pt-5 sm:pt-8">
      <h1 className="page-title">{t('genres')} <span className="grad-text">AW</span></h1>
      <div className="grid grid-cols-2 md:grid-cols-4 gap-3 sm:gap-4 mt-6 sm:mt-8">
        {GENRES.map((g, i) => {
          const count = db.comics.filter((c) => c.published && c.genres.includes(g)).length;
          const hue = 250 + i * 9;
          return (
            <Link key={g} to={`/explore?genre=${encodeURIComponent(g)}`}
              className="relative rounded-3xl p-4 sm:p-6 overflow-hidden card-hover shadow-card min-h-[104px] sm:min-h-[120px] flex flex-col justify-end"
              style={{ background: `linear-gradient(150deg, hsl(${hue} 80% 30%), hsl(${(hue + 55) % 360} 75% 16%))` }}>
              <span className="absolute -top-4 -end-2 text-7xl font-black text-white/10 select-none">{(lang === 'fa' ? GENRE_FA[g] : g).slice(0, 1)}</span>
              <span className="font-black text-lg relative">{lang === 'fa' ? GENRE_FA[g] : g}</span>
              <span className="text-white/70 text-sm relative">{count} {t('comics')}</span>
            </Link>
          );
        })}
      </div>
    </div>
  );
}

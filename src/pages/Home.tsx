import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import { Bookmark, ChevronLeft, ChevronRight, Eye, Play, Star } from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { chapterUnitLabel, fmtNum, type Comic } from '../lib/types';
import { AW_LOGO, ComicCard, Cover, GenreChips, SectionRow, StatusBadge } from '../components/ui';

function Hero({ comics }: { comics: Comic[] }) {
  const { t, lang, dir } = useI18n();
  const { user, db, toggleLibrary, latestChapter } = useStore();
  const [idx, setIdx] = useState(0);
  const featured = comics.filter((c) => c.featured);
  const list = featured.length ? featured : comics.slice(0, 5);

  useEffect(() => {
    if (list.length < 2) return;
    const id = setInterval(() => setIdx((i) => (i + 1) % list.length), 6000);
    return () => clearInterval(id);
  }, [list.length]);

  if (!list.length) return null;
  const comic = list[Math.min(idx, list.length - 1)];
  const latest = latestChapter(comic.id);
  const inLib = user && db.library.some((e) => e.userId === user.id && e.comicId === comic.id);
  const title = lang === 'fa' ? comic.titleFa : comic.title;
  const desc = lang === 'fa' ? comic.descriptionFa : comic.description;

  return (
    <section className="relative isolate mt-4 min-h-[410px] sm:min-h-[440px] md:min-h-[470px] overflow-hidden rounded-[1.75rem] sm:rounded-[2rem] border border-white/10 bg-[#100d1d] shadow-card">
      <AnimatePresence mode="wait">
        <motion.div key={comic.id} className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.025 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.65, ease: 'easeOut' }}>
          {comic.bannerUrl ? (
            <img src={comic.bannerUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full object-cover object-center" />
          ) : comic.coverUrl ? (
            <>
              <img src={comic.coverUrl} alt="" aria-hidden className="absolute inset-0 h-full w-full scale-110 object-cover blur-2xl opacity-45" />
              <img src={comic.coverUrl} alt="" aria-hidden className="absolute inset-y-0 end-0 h-full w-auto max-w-[72%] object-contain object-right sm:max-w-[58%]" />
            </>
          ) : (
            <Cover comic={comic} className="absolute inset-0 h-full w-full" />
          )}
          <div className="absolute inset-0 bg-gradient-to-t from-[#080710] via-[#080710]/65 to-[#080710]/10" />
          <div className="absolute inset-0" style={{ background: dir === 'rtl'
            ? 'linear-gradient(to left, rgba(8,7,16,.92) 0%, rgba(8,7,16,.72) 42%, rgba(8,7,16,.08) 100%)'
            : 'linear-gradient(to right, rgba(8,7,16,.92) 0%, rgba(8,7,16,.72) 42%, rgba(8,7,16,.08) 100%)' }} />
        </motion.div>
      </AnimatePresence>

      <div className="relative z-10 flex min-h-[410px] items-end px-4 pb-20 pt-8 sm:min-h-[440px] sm:px-7 sm:pb-8 md:min-h-[470px] md:px-10">
        <AnimatePresence mode="wait">
          <motion.div key={comic.id + '-txt'} initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0, y: 8 }} transition={{ duration: 0.35 }}
            className="w-full max-w-[ min(100%, 38rem)]">
            <div className="mb-3 flex flex-wrap items-center gap-2">
              <span className="rounded-full grad-btn px-3 py-1 text-[10px] font-black uppercase tracking-[.16em] text-white">{comic.type}</span>
              <StatusBadge status={comic.status} />
              {comic.rating > 0 && (
                <span className="flex items-center gap-1 rounded-full bg-black/35 px-2 py-1 text-xs font-bold backdrop-blur-sm">
                  <Star size={13} className="fill-amber-300 text-amber-300" />{comic.rating.toFixed(1)}
                </span>
              )}
              <span className="flex items-center gap-1 rounded-full bg-black/30 px-2 py-1 text-xs text-white/75 backdrop-blur-sm">
                <Eye size={13} />{fmtNum(comic.views)}
              </span>
            </div>

            <h1 className="max-w-2xl text-balance text-3xl font-black leading-[1.18] drop-shadow-lg sm:text-4xl md:text-5xl">
              {title}
            </h1>
            {desc && <p className="mt-3 line-clamp-2 max-w-xl text-sm leading-7 text-white/75 sm:text-base">{desc}</p>}
            {comic.genres.length > 0 && <div className="mt-3 max-w-xl"><GenreChips genres={comic.genres} /></div>}
            {latest && <p className="mt-3 text-xs font-bold text-aw-cyan sm:text-sm">{t('lastChapter')}: {chapterUnitLabel(latest.unit, lang)} {latest.number}</p>}

            <div className="mt-5 flex flex-wrap items-center gap-2.5 sm:gap-3">
              {latest && (
                <Link to={`/read/${comic.slug}/${latest.id}`}
                  className="grad-btn flex min-h-11 items-center gap-2 rounded-full px-5 py-2.5 text-sm font-black text-white shadow-glow sm:px-6 sm:text-base">
                  <Play size={17} className="fill-white" />{t('readNow')}
                </Link>
              )}
              <Link to={`/comic/${comic.slug}`} className="glass flex min-h-11 items-center rounded-full px-5 py-2.5 text-sm font-bold transition hover:border-aw-purple/60 sm:text-base">
                {t('details')}
              </Link>
              {user && (
                <button onClick={() => toggleLibrary(comic.id)} aria-pressed={!!inLib}
                  className={`glass flex min-h-11 items-center gap-2 rounded-full px-4 py-2.5 text-sm font-bold transition ${inLib ? 'border-aw-pink/50 text-aw-pink' : ''}`}>
                  <Bookmark size={16} className={inLib ? 'fill-aw-pink' : ''} />{t(inLib ? 'inLibrary' : 'addLibrary')}
                </button>
              )}
            </div>
          </motion.div>
        </AnimatePresence>
      </div>

      {list.length > 1 && (
        <div className="absolute bottom-3 end-3 z-20 flex items-center gap-2 rounded-full border border-white/10 bg-black/45 px-2 py-1.5 shadow-lg backdrop-blur-md sm:bottom-5 sm:end-5">
          <button aria-label="Previous featured title" onClick={() => setIdx((idx - 1 + list.length) % list.length)}
            className="grid h-8 w-8 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white">
            <ChevronRight size={17} />
          </button>
          <div className="flex items-center gap-1.5 px-1">
            {list.map((c, i) => (
              <button key={c.id} aria-label={`Slide ${i + 1}`} aria-current={i === idx ? 'true' : undefined} onClick={() => setIdx(i)}
                className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-6 grad-btn' : 'w-1.5 bg-white/40 hover:bg-white/70'}`} />
            ))}
          </div>
          <button aria-label="Next featured title" onClick={() => setIdx((idx + 1) % list.length)}
            className="grid h-8 w-8 place-items-center rounded-full text-white/80 transition hover:bg-white/10 hover:text-white">
            <ChevronLeft size={17} />
          </button>
        </div>
      )}
    </section>
  );
}

export default function Home() {
  const { t, lang } = useI18n();
  const { db, user, loading } = useStore();
  const comics = useMemo(() => db.comics.filter((c) => c.published), [db.comics]);

  const sections = useMemo(() => {
    const byViews = [...comics].sort((a, b) => b.views - a.views);
    const byUpdated = [...comics].sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt));
    const byCreated = [...comics].sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
    const trending = [...comics].sort((a, b) =>
      (b.views / Math.max(1, (Date.now() - +new Date(b.updatedAt)) / 86400000 + 1)) -
      (a.views / Math.max(1, (Date.now() - +new Date(a.updatedAt)) / 86400000 + 1)));
    const progressIds = user
      ? db.progress.filter((p) => p.userId === user.id)
          .sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt)).map((p) => p.comicId)
      : [];
    const map: Record<string, Comic[]> = {
      continue: progressIds.map((id) => comics.find((c) => c.id === id)).filter(Boolean) as Comic[],
      trending, popular: byViews, latest: byUpdated, new: byCreated,
      editors: comics.filter((c) => c.editorsPick),
      completed: comics.filter((c) => c.status === 'completed'),
      gems: comics.filter((c) => c.rating >= 4.7 && c.views < 1000000),
    };
    return db.sections.filter((s) => s.enabled).map((s) => ({
      ...s, items: (map[s.key] || []).slice(0, 12),
    }));
  }, [comics, db.sections, db.progress, user]);

  if (loading) {
    return (
      <div className="mt-4 space-y-6">
        <div className="skeleton rounded-[2rem] h-[min(78dvh,440px)] grid place-items-center"><img src={AW_LOGO} alt="ANIME WORLD" className="w-28 h-28 rounded-3xl object-contain bg-black shadow-glow" /></div>
        <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3 sm:gap-4">
          {Array.from({ length: 6 }).map((_, i) => <div key={i} className="skeleton rounded-2xl aspect-[2/3]" />)}
        </div>
      </div>
    );
  }

  return (
    <div>
      <Hero comics={comics} />
      {sections.map((s) => (
        <SectionRow key={s.key}
          title={lang === 'fa' ? s.titleFa : s.titleEn}
          comics={s.items}
          href={s.key === 'latest' ? '/latest' : s.key === 'trending' ? '/trending' : '/explore'} />
      ))}
      {comics.length > 0 && (
        <section className="mt-10 md:mt-14 glass rounded-[2rem] p-5 sm:p-8 md:p-12 text-center relative overflow-hidden">
          <img src={AW_LOGO} alt="ANIME WORLD official mascot" className="w-28 h-28 sm:w-36 sm:h-36 md:w-44 md:h-44 rounded-[2rem] object-contain bg-black mx-auto shadow-glow border border-aw-purple/40" />
          <h2 className="text-2xl md:text-3xl font-black mt-3">{t('slogan')}</h2>
          <p className="text-aw-muted mt-2">{t('tagline')}</p>
          <Link to="/explore" className="inline-block mt-6 grad-btn text-white font-black px-8 py-3 rounded-full shadow-glow">
            {t('explore')}
          </Link>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-10 max-w-2xl mx-auto">
            {comics.slice(0, 4).map((c) => <ComicCard key={c.id} comic={c} compact />)}
          </div>
        </section>
      )}
    </div>
  );
}

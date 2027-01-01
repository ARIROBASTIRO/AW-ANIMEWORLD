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
    <section className="relative mt-4 rounded-[2rem] overflow-hidden shadow-card min-h-[min(74dvh,560px)] md:min-h-[480px]">
      <AnimatePresence mode="wait">
        <motion.div key={comic.id} className="absolute inset-0"
          initial={{ opacity: 0, scale: 1.04 }} animate={{ opacity: 1, scale: 1 }} exit={{ opacity: 0 }}
          transition={{ duration: 0.7 }}>
          {comic.bannerUrl
            ? <img src={comic.bannerUrl} alt="" className="w-full h-full object-cover object-top" />
            : comic.coverUrl ? (
              <>
                <img src={comic.coverUrl} alt="" aria-hidden className="absolute inset-0 w-full h-full object-cover scale-110 blur-2xl opacity-60" />
                <img src={comic.coverUrl} alt={comic.title} className="absolute inset-0 w-full h-full object-cover object-top sm:inset-y-0 sm:end-0 sm:start-auto sm:w-auto sm:max-w-[55%] sm:object-contain" />
              </>
            ) : <Cover comic={comic} className="w-full h-full" />}
          <div className="absolute inset-0 bg-gradient-to-t from-aw-bg/85 via-aw-bg/20 to-transparent" />
          <div className="absolute inset-0" style={{ background: dir === 'rtl'
            ? 'linear-gradient(to left, rgba(8,7,16,.45), transparent 60%)'
            : 'linear-gradient(to right, rgba(8,7,16,.45), transparent 60%)' }} />
        </motion.div>
      </AnimatePresence>

      <div className="relative z-10 flex flex-col justify-end min-h-[min(74dvh,560px)] md:min-h-[480px] p-3 pb-12 sm:p-6 sm:pb-6 md:p-10">
        <motion.div key={comic.id + '-txt'} initial={{ opacity: 0, y: 18 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.15 }}
          className="w-full max-w-xl rounded-3xl border border-white/10 bg-black/25 backdrop-blur-sm p-3.5 sm:p-6 shadow-card">
          <div className="flex flex-wrap items-center gap-2">
            <span className="text-[11px] font-black tracking-[.2em] px-2.5 py-1 rounded-full grad-btn text-white uppercase">{comic.type}</span>
            <StatusBadge status={comic.status} />
          </div>
          <h1 className="font-black leading-tight drop-shadow mt-2 sm:mt-3" style={{fontSize:'clamp(1.35rem,6vw,3rem)'}}>{title}</h1>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 mt-2 text-sm">
            {latest && <span className="text-aw-cyan font-bold">{t('lastChapter')}: {chapterUnitLabel(latest.unit, lang)} {latest.number}</span>}
            {comic.rating > 0 && (
              <span className="flex items-center gap-1 font-bold"><Star size={14} className="text-amber-300 fill-amber-300" />{comic.rating.toFixed(1)}</span>
            )}
            <span className="flex items-center gap-1 text-aw-muted"><Eye size={14} />{fmtNum(comic.views)}</span>
          </div>
          {desc && <p className="hidden sm:block text-aw-muted mt-3 leading-relaxed line-clamp-2 max-w-xl text-sm sm:text-base">{desc}</p>}
          {comic.genres.length > 0 && <div className="hidden sm:block mt-3"><GenreChips genres={comic.genres} /></div>}
          <div className="flex gap-2 mt-3.5 sm:mt-5 sm:flex-wrap sm:gap-3">
            {latest && (
              <Link to={`/read/${comic.slug}/${latest.id}`}
                className="flex-[1.25] grad-btn text-white font-black h-11 sm:h-12 px-3 sm:px-6 rounded-2xl flex items-center justify-center gap-1.5 text-[13px] sm:text-base whitespace-nowrap min-w-0 shadow-glow">
                <Play size={18} className="fill-white" />{t('readNow')}
              </Link>
            )}
            <Link to={`/comic/${comic.slug}`} className="flex-1 glass font-bold h-11 sm:h-12 px-3 sm:px-6 rounded-2xl flex items-center justify-center text-[13px] sm:text-base whitespace-nowrap min-w-0 hover:border-aw-purple/60 transition">
              {t('details')}
            </Link>
            {user && (
              <button onClick={() => toggleLibrary(comic.id)}
                className={`flex-1 glass font-bold h-11 sm:h-12 px-3 sm:px-5 rounded-2xl flex items-center justify-center gap-1.5 text-[13px] sm:text-base whitespace-nowrap min-w-0 transition ${inLib ? 'text-aw-pink border-aw-pink/50' : ''}`}>
                <Bookmark size={17} className={inLib ? 'fill-aw-pink' : ''} />{t(inLib ? 'inLibrary' : 'addLibrary')}
              </button>
            )}
          </div>
        </motion.div>
      </div>

      <div className="absolute bottom-5 end-6 z-10 flex items-center gap-2">
        <button aria-label="Previous" onClick={() => setIdx((idx - 1 + list.length) % list.length)}
          className="glass rounded-full p-2 hover:border-aw-purple/60 transition"><ChevronRight size={17} /></button>
        <div className="flex gap-1.5">
          {list.map((c, i) => (
            <button key={c.id} aria-label={`Slide ${i + 1}`} onClick={() => setIdx(i)}
              className={`h-1.5 rounded-full transition-all ${i === idx ? 'w-7 grad-btn' : 'w-2.5 bg-white/30'}`} />
          ))}
        </div>
        <button aria-label="Next" onClick={() => setIdx((idx + 1) % list.length)}
          className="glass rounded-full p-2 hover:border-aw-purple/60 transition"><ChevronLeft size={17} /></button>
      </div>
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

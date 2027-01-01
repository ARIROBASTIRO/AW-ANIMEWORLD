import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Link, Navigate, useNavigate, useParams } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  ArrowLeft, ArrowRight, Check, Flag, Home,
  Maximize, Settings2, X, ZoomIn, ZoomOut,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { chapterUnitLabel, uid } from '../lib/types';
import { FancySelect, PageArt } from '../components/ui';

export default function Reader() {
  const { comicSlug, chapterId } = useParams();
  const { t, lang } = useI18n();
  const { db, user, prefs, setPrefs, comicBySlug, chaptersOf, saveProgress, update, loading } = useStore();
  const navigate = useNavigate();
  const [page, setPage] = useState(0);
  const [livePercent, setLivePercent] = useState(0);
  const [zoom, setZoom] = useState(1);
  const [toolbar, setToolbar] = useState(true);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [reported, setReported] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);
  const pageRefs = useRef<(HTMLDivElement | null)[]>([]);
  const progressBarRef = useRef<HTMLDivElement>(null);
  const lastSave = useRef(0);
  const latestPositionRef = useRef<{ page: number; percent: number }>({ page: 0, percent: 0 });
  // Vertical-resume bookkeeping: which chapter's saved page was restored,
  // and whether we are still pinning the scroll position while images load.
  const restoredForRef = useRef<string | null>(null);
  const restoringRef = useRef(false);
  const restorePageRef = useRef(0);
  const prevModeRef = useRef(prefs.mode);
  // Page-mode gesture bookkeeping: a vertical scroll inside a tall page
  // must never be mistaken for a horizontal swipe to another page.
  const pageScrollRef = useRef<HTMLDivElement>(null);
  const touchRef = useRef<{ x: number; y: number; scrollTop: number } | null>(null);
  // Toolbar toggling: only a clean tap/click (no drag, no scroll, no
  // swipe) may show/hide the bars. A drag that ends in a click event
  // must never make them vanish.
  const tapStartRef = useRef<{ x: number; y: number; scrollTop: number } | null>(null);
  const suppressToggleUntilRef = useRef(0);

  const comic = comicSlug ? comicBySlug(comicSlug) : undefined;
  const chapters = useMemo(() => (comic ? chaptersOf(comic.id) : []), [comic, chaptersOf]);
  const chapter = chapters.find((c) => c.id === chapterId);
  const chapterIndex = chapter ? chapters.findIndex((c) => c.id === chapter.id) : -1;
  const prev = chapterIndex > 0 ? chapters[chapterIndex - 1] : undefined;
  const next = chapterIndex >= 0 && chapterIndex < chapters.length - 1 ? chapters[chapterIndex + 1] : undefined;
  const totalPages = chapter?.pages.length || 0;
  const percent = totalPages ? Math.round(((page + 1) / totalPages) * 100) : 0;

  const scrollToPage = useCallback((pg: number) => {
    const el = scrollRef.current;
    const target = pageRefs.current[pg];
    if (!el || !target) return false;
    const top = el.scrollTop + target.getBoundingClientRect().top - el.getBoundingClientRect().top - 8;
    el.scrollTo({ top: Math.max(0, top), behavior: 'auto' });
    return true;
  }, []);

  // Pin the vertical scroll position to a page until layout settles.
  // Images are lazy-loaded with unknown heights, so a single scroll on
  // mount lands in the wrong place as pages above load and grow.
  const beginVerticalRestore = useCallback((pg: number, savedPercent?: number) => {
    restorePageRef.current = pg;
    restoringRef.current = true;
    let lastHeight = -1;
    let stableChecks = 0;
    let tries = 0;
    const tick = () => {
      if (!restoringRef.current) return;
      const el = scrollRef.current;
      if (el && typeof savedPercent === 'number' && savedPercent > 0) {
        const range = Math.max(0, el.scrollHeight - el.clientHeight);
        el.scrollTo({ top: range * Math.min(100, Math.max(0, savedPercent)) / 100, behavior: 'auto' });
      } else {
        scrollToPage(restorePageRef.current);
      }
      const img = pageRefs.current[restorePageRef.current]?.querySelector('img');
      const height = el ? el.scrollHeight : 0;
      if (height === lastHeight && (!img || img.complete)) stableChecks += 1;
      else stableChecks = 0;
      lastHeight = height;
      tries += 1;
      // Done once heights stop changing, or give up after ~6s so the
      // reader never fights the user.
      if (stableChecks >= 4 || tries > 50) {
        const current = scrollRef.current;
        if (current && progressBarRef.current) {
          const range = current.scrollHeight - current.clientHeight;
          const value = range > 0 ? (current.scrollTop / range) * 100 : percent;
          const clamped = Math.max(0, Math.min(100, value));
          progressBarRef.current.style.width = `${clamped}%`;
          setLivePercent(Number(clamped.toFixed(1)));
        }
        restoringRef.current = false;
        return;
      }
      timer = window.setTimeout(tick, 120);
    };
    let timer = window.setTimeout(tick, 0);
    return () => { window.clearTimeout(timer); restoringRef.current = false; };
  }, [scrollToPage, percent]);

  // Restore saved page for this chapter (once catalog/progress are loaded).
  useEffect(() => {
    if (!comic || !chapter || loading) return;
    if (restoredForRef.current === chapter.id) return;
    restoredForRef.current = chapter.id;
    const p = user
      ? db.progress.find((x) => x.userId === user.id && x.comicId === comic.id && x.chapterId === chapter.id)
      : undefined;
    const saved = p ? Math.min(p.page, Math.max(0, chapter.pages.length - 1)) : 0;
    setPage(saved);
    latestPositionRef.current = { page: saved, percent: p?.percent ?? 0 };
    if (prefs.mode === 'vertical' && p && p.percent > 0) return beginVerticalRestore(saved, p.percent);
    if (prefs.mode === 'vertical' && saved > 0) return beginVerticalRestore(saved);
    if (prefs.mode === 'vertical') scrollRef.current?.scrollTo({ top: 0 });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chapterId, comic?.id, chapter?.id, user?.id, loading]);

  // Switching into vertical mode mid-chapter: land on the current page.
  useEffect(() => {
    const prevMode = prevModeRef.current;
    prevModeRef.current = prefs.mode;
    if (prevMode !== 'vertical' && prefs.mode === 'vertical' && page > 0) {
      return beginVerticalRestore(page);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.mode]);

  const persist = useCallback((pg: number, exactPercent?: number, force = false) => {
    if (!comic || !chapter || !user) return;
    if (restoredForRef.current !== chapter.id) return;
    const now = Date.now();
    latestPositionRef.current = {
      page: pg,
      // In vertical mode keep the precise scroll percentage when page state
      // changes; in page mode use the discrete page percentage.
      percent: exactPercent ?? (prefs.mode === 'vertical'
        ? latestPositionRef.current.percent
        : (totalPages ? Math.round(((pg + 1) / totalPages) * 100) : 0)),
    };
    if (!force && now - lastSave.current < 800) return;
    lastSave.current = now;
    saveProgress(comic.id, chapter.id, pg, latestPositionRef.current.percent);
  }, [comic, chapter, user, totalPages, prefs.mode, saveProgress]);

  useEffect(() => { persist(page); }, [page, persist]);

  // Save the latest exact vertical position when the tab is backgrounded,
  // the browser navigates away, or the reader component unmounts.
  useEffect(() => {
    const saveLatest = () => persist(latestPositionRef.current.page, latestPositionRef.current.percent, true);
    const onVisibility = () => { if (document.visibilityState === 'hidden') saveLatest(); };
    window.addEventListener('pagehide', saveLatest);
    document.addEventListener('visibilitychange', onVisibility);
    return () => {
      saveLatest();
      window.removeEventListener('pagehide', saveLatest);
      document.removeEventListener('visibilitychange', onVisibility);
    };
  }, [persist]);

  const goNextChapter = useCallback(() => {
    if (next && comic) navigate(`/read/${comic.slug}/${next.id}`);
  }, [next, comic, navigate]);

  const stepPage = useCallback((delta: number) => {
    setPage((p) => {
      const np = p + delta;
      if (np >= totalPages) {
        if (prefs.autoNext) goNextChapter();
        return p;
      }
      return Math.max(0, np);
    });
  }, [totalPages, prefs.autoNext, goNextChapter]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (prefs.mode !== 'page') return;
      const forward = prefs.direction === 'rtl' ? 'ArrowLeft' : 'ArrowRight';
      const back = prefs.direction === 'rtl' ? 'ArrowRight' : 'ArrowLeft';
      if (e.key === forward || e.key === ' ') { e.preventDefault(); stepPage(1); }
      if (e.key === back) { e.preventDefault(); stepPage(-1); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [prefs.mode, prefs.direction, stepPage]);

  // Vertical mode: track scroll progress.
  const onScroll = () => {
    const el = scrollRef.current;
    if (!el || !totalPages) return;
    if (!restoringRef.current) {
      const range = el.scrollHeight - el.clientHeight;
      const value = range > 0 ? (el.scrollTop / range) * 100 : 0;
      const clamped = Math.max(0, Math.min(100, value));
      // Keep the numeric footer percentage tied to the exact scroll distance,
      // not to the current page index (which changes only after crossing pages).
      setLivePercent(Number(clamped.toFixed(1)));
      if (progressBarRef.current) progressBarRef.current.style.width = `${clamped}%`;
    }
    if (restoringRef.current) return;
    // Current page = last page whose top has passed the upper third of
    // the viewport (accurate even when page heights differ).
    const threshold = el.getBoundingClientRect().top + el.clientHeight * 0.35;
    let pg = 0;
    for (let i = 0; i < pageRefs.current.length; i += 1) {
      const node = pageRefs.current[i];
      if (node && node.getBoundingClientRect().top <= threshold) pg = i;
      else if (node) break;
    }
    latestPositionRef.current = { page: pg, percent: Number(clamped.toFixed(1)) };
    persist(pg, clamped);
    if (pg !== page) setPage(pg);
  };

  // Any real user gesture cancels the resume pinning immediately.
  const cancelRestore = () => { restoringRef.current = false; };

  // Record where a press started so the following click can tell a
  // clean tap apart from a drag/scroll/swipe.
  const noteTapStart = (x: number, y: number, scrollTop: number) => {
    tapStartRef.current = { x, y, scrollTop };
  };
  const toggleToolbarOnCleanTap = (x: number, y: number, scrollTop: number) => {
    if (Date.now() < suppressToggleUntilRef.current) return;
    const start = tapStartRef.current;
    tapStartRef.current = null;
    if (start && (Math.hypot(x - start.x, y - start.y) > 10
      || Math.abs(scrollTop - start.scrollTop) > 4)) return;
    setToolbar((v) => !v);
  };

  if (!comic) return <Navigate to="/explore" replace />;
  if (!chapter) return <Navigate to={`/comic/${comic.slug}`} replace />;

  const bg = prefs.background === 'black' ? '#000' : prefs.background === 'purple' ? '#150f2b' : '#0a0814';
  const title = lang === 'fa' ? comic.titleFa : comic.title;

  const markCompleted = () => {
    if (user) saveProgress(comic.id, chapter.id, totalPages - 1, 100);
    setPage(totalPages - 1);
  };

  const report = () => {
    if (!user) { navigate('/auth'); return; }
    update((d) => ({
      ...d,
      reports: [{ id: uid(), userId: user.id, target: `chapter:${comic.slug}/${chapter.number}`, reason: 'Chapter reported from reader', status: 'open' as const, createdAt: new Date().toISOString() }, ...d.reports],
    }));
    setReported(true);
  };

  const pageEl = (url: string, key: string, index?: number) => (
    <div key={key}
      ref={index === undefined ? undefined : (node) => { pageRefs.current[index] = node; }}
      style={{ marginBottom: prefs.mode === 'vertical' ? prefs.pageSpacing : 0 }}>
      <PageArt url={url}
        className={`${prefs.fit === 'width' ? 'w-full' : 'h-[calc(100vh-140px)] w-auto mx-auto'} block select-none`} />
    </div>
  );

  return (
    <div className="fixed inset-0 z-[70] flex flex-col" style={{ background: bg }}>
      {/* Toolbar */}
      <AnimatePresence>
        {toolbar && (
          <motion.header initial={{ y: -56 }} animate={{ y: 0 }} exit={{ y: -56 }}
            className="backdrop-blur-xl bg-black/55 border-b border-aw-purple/20 z-20">
            <div className="max-w-5xl mx-auto px-2 sm:px-3 min-h-14 py-1 flex items-center gap-1 sm:gap-2">
              <Link to={`/comic/${comic.slug}`} className="grid place-items-center min-w-11 min-h-11 hover:text-aw-purple transition shrink-0" aria-label={t('backToComic')}>
                <Home size={19} />
              </Link>
              <div className="flex-1 min-w-0 leading-tight">
                <div className="font-black truncate text-sm md:text-base">{title}</div>
                <div className="text-[11px] text-aw-muted">
                  {chapterUnitLabel(chapter.unit, lang)} {chapter.number}{chapter.title ? ` — ${chapter.title}` : ''} · {page + 1}/{totalPages}
                </div>
              </div>
              <FancySelect className="w-auto min-w-[8rem] hidden md:block" value={chapter.id} ariaLabel={t('chapters')}
                onChange={(v) => navigate(`/read/${comic.slug}/${v}`)}
                options={chapters.map((c) => ({ value: c.id, label: `${chapterUnitLabel(c.unit, lang)} ${c.number}` }))} />
              <button onClick={() => setZoom((z) => Math.max(0.6, +(z - 0.15).toFixed(2)))} className="hidden sm:grid place-items-center min-w-11 min-h-11 hover:text-aw-purple" aria-label={t('zoomOut')}><ZoomOut size={18} /></button>
              <button onClick={() => setZoom((z) => Math.min(2.4, +(z + 0.15).toFixed(2)))} className="hidden sm:grid place-items-center min-w-11 min-h-11 hover:text-aw-purple" aria-label={t('zoomIn')}><ZoomIn size={18} /></button>
              <button onClick={() => {
                if (document.fullscreenElement) void document.exitFullscreen();
                else void document.documentElement.requestFullscreen().catch(() => {});
              }} className="grid place-items-center min-w-11 min-h-11 hover:text-aw-purple" aria-label={t('fullscreen')}><Maximize size={18} /></button>
              <button onClick={() => setSettingsOpen((v) => !v)} className="grid place-items-center min-w-11 min-h-11 hover:text-aw-purple" aria-label={t('readerSettings')}><Settings2 size={18} /></button>
            </div>
            {prefs.showProgress && (
              <div className="h-1 bg-aw-surface">
                <div
                  ref={progressBarRef}
                  className={`h-full grad-btn ${prefs.mode === 'page' ? 'transition-[width] duration-300 ease-out' : ''}`}
                  style={{ width: prefs.mode === 'vertical' ? `${totalPages ? 100 / totalPages : 0}%` : `${percent}%` }}
                />
              </div>
            )}
          </motion.header>
        )}
      </AnimatePresence>

      {/* Settings panel */}
      <AnimatePresence>
        {settingsOpen && (
          <motion.aside initial={{ y: 40, opacity: 0 }} animate={{ y: 0, opacity: 1 }} exit={{ y: 40, opacity: 0 }}
            className="absolute z-30 glass shadow-card space-y-4 text-sm inset-x-3 bottom-3 rounded-3xl p-5 max-h-[78dvh] overflow-y-auto sm:inset-x-auto sm:bottom-auto sm:top-16 sm:end-3 sm:w-72"
            style={{ paddingBottom: 'calc(env(safe-area-inset-bottom) + 20px)' }}>
            <div className="flex items-center justify-between">
              <b>{t('readerSettings')}</b>
              <button onClick={() => setSettingsOpen(false)} aria-label="Close"><X size={17} /></button>
            </div>
            <div>
              <div className="text-aw-muted font-bold mb-1.5">{t('readerDefaults')}</div>
              <div className="flex gap-1.5">
                <button className={`chip ${prefs.mode === 'vertical' ? 'active' : ''}`} onClick={() => setPrefs({ mode: 'vertical' })}>{t('vertical')}</button>
                <button className={`chip ${prefs.mode === 'page' ? 'active' : ''}`} onClick={() => setPrefs({ mode: 'page' })}>{t('pageMode')}</button>
              </div>
            </div>
            <div>
              <div className="text-aw-muted font-bold mb-1.5">{t('direction')}</div>
              <div className="flex gap-1.5">
                <button className={`chip ${prefs.direction === 'rtl' ? 'active' : ''}`} onClick={() => setPrefs({ direction: 'rtl' })}>RTL</button>
                <button className={`chip ${prefs.direction === 'ltr' ? 'active' : ''}`} onClick={() => setPrefs({ direction: 'ltr' })}>LTR</button>
              </div>
            </div>
            <div>
              <div className="text-aw-muted font-bold mb-1.5">{t('background')}</div>
              <div className="flex gap-1.5">
                {(['dark', 'black', 'purple'] as const).map((b) => (
                  <button key={b} className={`chip ${prefs.background === b ? 'active' : ''}`} onClick={() => setPrefs({ background: b })}>{b}</button>
                ))}
              </div>
            </div>
            <div>
              <div className="text-aw-muted font-bold mb-1.5">Fit</div>
              <div className="flex gap-1.5">
                <button className={`chip ${prefs.fit === 'width' ? 'active' : ''}`} onClick={() => setPrefs({ fit: 'width' })}>{t('fitWidth')}</button>
                <button className={`chip ${prefs.fit === 'height' ? 'active' : ''}`} onClick={() => setPrefs({ fit: 'height' })}>{t('fitHeight')}</button>
              </div>
            </div>
            <label className="block">
              <span className="text-aw-muted font-bold">{t('pageSpacing')}: {prefs.pageSpacing}px</span>
              <input type="range" min={0} max={40} value={prefs.pageSpacing}
                onChange={(e) => setPrefs({ pageSpacing: Number(e.target.value) })} className="w-full accent-purple-500 mt-1" />
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={prefs.autoNext} onChange={(e) => setPrefs({ autoNext: e.target.checked })} className="accent-purple-500" />
              {t('autoNext')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={prefs.showProgress} onChange={(e) => setPrefs({ showProgress: e.target.checked })} className="accent-purple-500" />
              {t('showProgress')}
            </label>
            <button onClick={() => setZoom(1)} className="chip">Zoom {Math.round(zoom * 100)}%</button>
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Reading area */}
      {prefs.mode === 'vertical' ? (
        <div ref={scrollRef} onScroll={onScroll} className="flex-1 overflow-y-auto"
          onPointerDown={(e) => { cancelRestore(); noteTapStart(e.clientX, e.clientY, scrollRef.current?.scrollTop ?? 0); }}
          onWheel={cancelRestore} onTouchStart={cancelRestore}
          onLoadCapture={() => { if (restoringRef.current) scrollToPage(restorePageRef.current); }}
          onClick={(e) => toggleToolbarOnCleanTap(e.clientX, e.clientY, scrollRef.current?.scrollTop ?? 0)}>
          <div className="mx-auto py-2 sm:py-4 px-0 sm:px-2" style={{ maxWidth: 860 * zoom }}>
            {chapter.pages.map((p, i) => pageEl(p.url, p.id, i))}
            <ChapterEnd comicSlug={comic.slug} prev={prev} next={next} onComplete={markCompleted} />
          </div>
        </div>
      ) : (
        <div className="flex-1 relative overflow-hidden flex items-center justify-center touch-pan-y select-none"
          onDragStart={(e) => e.preventDefault()}
          onPointerDown={(e) => {
            if (e.pointerType === 'mouse' && e.button !== 0) return;
            touchRef.current = {
              x: e.clientX,
              y: e.clientY,
              scrollTop: pageScrollRef.current?.scrollTop ?? 0,
            };
            noteTapStart(e.clientX, e.clientY, pageScrollRef.current?.scrollTop ?? 0);
          }}
          onPointerUp={(e) => {
            const start = touchRef.current;
            touchRef.current = null;
            if (!start) return;
            const dx = e.clientX - start.x;
            const dy = e.clientY - start.y;
            // Any real drag (swipe or scroll) must not also toggle the
            // toolbar via the click event that follows.
            if (Math.hypot(dx, dy) > 10) suppressToggleUntilRef.current = Date.now() + 400;
            // Scrolling within a tall page is reading, not navigation:
            // if the page actually scrolled, or the gesture was mostly
            // vertical/diagonal, never change page. Only a clearly
            // horizontal drag turns the page: toward the right is the
            // next page, toward the left is the previous page — the
            // same in Persian and English, finger or mouse.
            const scrolled = Math.abs((pageScrollRef.current?.scrollTop ?? 0) - start.scrollTop) > 4;
            if (scrolled) return;
            if (Math.abs(dx) < 45 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
            stepPage(dx > 0 ? 1 : -1);
          }}
          onPointerCancel={() => { touchRef.current = null; }}
          onClick={(e) => toggleToolbarOnCleanTap(e.clientX, e.clientY, pageScrollRef.current?.scrollTop ?? 0)}>
          <AnimatePresence mode="wait">
            <motion.div key={page} ref={pageScrollRef} initial={{ opacity: 0, x: prefs.direction === 'rtl' ? -40 : 40 }}
              animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0 }} transition={{ duration: 0.22 }}
              style={{ width: `min(${860 * zoom}px, 96vw)` }} className="max-h-full overflow-y-auto no-scrollbar touch-pan-y">
              {chapter.pages[page] && pageEl(chapter.pages[page].url, chapter.pages[page].id)}
            </motion.div>
          </AnimatePresence>
        </div>
      )}

      {/* Bottom bar */}
      <AnimatePresence>
        {toolbar && (
          <motion.footer initial={{ y: 64 }} animate={{ y: 0 }} exit={{ y: 64 }}
            className="backdrop-blur-xl bg-black/55 border-t border-aw-purple/20 z-20">
            <div className="max-w-5xl mx-auto px-2 sm:px-3 py-2.5 flex items-center gap-1.5 sm:gap-2" style={{paddingBottom:'calc(env(safe-area-inset-bottom) + 10px)'}}>
              {prev ? (
                <Link to={`/read/${comic.slug}/${prev.id}`} className="glass font-bold px-3 sm:px-4 min-h-11 py-2.5 rounded-full flex items-center gap-1.5 text-sm">
                  <ArrowRight size={15} />{t('prevChapter')}
                </Link>
              ) : <span className="w-28" />}
              <div className="flex min-w-[76px] flex-1 flex-col items-center justify-center gap-1.5 px-1">
                <div className="flex items-baseline gap-0.5 rounded-full border border-aw-purple/25 bg-aw-purple/10 px-3 py-1 shadow-[0_0_18px_rgba(168,85,247,0.10)]">
                  <span className="text-base font-black tabular-nums tracking-tight text-white">
                    {prefs.mode === 'vertical' ? livePercent.toFixed(1) : percent}
                  </span>
                  <span className="text-[11px] font-bold text-aw-purple">%</span>
                </div>
                <div className="h-1 w-full max-w-24 overflow-hidden rounded-full bg-white/10">
                  <div
                    className="h-full rounded-full grad-btn"
                    style={{ width: `${prefs.mode === 'vertical' ? livePercent : percent}%` }}
                  />
                </div>
              </div>
              <button onClick={report} className="glass font-bold px-3.5 py-2.5 rounded-full text-sm flex items-center gap-1.5 text-aw-muted">
                <Flag size={14} /><span className="hidden sm:inline">{reported ? t('reportSent') : t('report')}</span>
              </button>
              {next ? (
                <Link to={`/read/${comic.slug}/${next.id}`} className="grad-btn text-white font-black px-3 sm:px-4 min-h-11 py-2.5 rounded-full flex items-center gap-1.5 text-sm shadow-glow">
                  {t('nextChapter')}<ArrowLeft size={15} />
                </Link>
              ) : (
                <Link to={`/comic/${comic.slug}`} className="grad-btn text-white font-black px-4 py-2.5 rounded-full text-sm shadow-glow">
                  {t('backToComic')}
                </Link>
              )}
            </div>
          </motion.footer>
        )}
      </AnimatePresence>
    </div>
  );
}

function ChapterEnd({ comicSlug, prev, next, onComplete }: {
  comicSlug: string;
  prev?: { id: string; number: number };
  next?: { id: string; number: number };
  onComplete: () => void;
}) {
  const { t } = useI18n();
  return (
    <div className="text-center py-12" onClick={(e) => e.stopPropagation()}>
      <div className="text-4xl font-black grad-text">AW</div>
      <div className="flex flex-wrap justify-center gap-3 mt-6">
        {prev && (
          <Link to={`/read/${comicSlug}/${prev.id}`} className="glass font-bold px-5 py-3 rounded-full">{t('prevChapter')}</Link>
        )}
        <button onClick={onComplete} className="glass font-bold px-5 py-3 rounded-full flex items-center gap-1.5">
          <Check size={16} className="text-emerald-300" />{t('markCompleted')}
        </button>
        {next ? (
          <Link to={`/read/${comicSlug}/${next.id}`} className="grad-btn text-white font-black px-6 py-3 rounded-full shadow-glow">{t('nextChapter')}</Link>
        ) : (
          <Link to={`/comic/${comicSlug}`} className="grad-btn text-white font-black px-6 py-3 rounded-full shadow-glow">{t('backToComic')}</Link>
        )}
      </div>
    </div>
  );
}

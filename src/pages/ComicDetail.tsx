import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  ArrowDownWideNarrow, ArrowUpNarrowWide, Bell, BellRing, Bookmark, Check,
  Eye, Flag, Heart, Play, Search, Share2, Star,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { chapterUnitLabel, fmtNum, uid, type LibraryStatus } from '../lib/types';
import { FancySelect, Avatar, ComicCard, Cover, EmptyState, GenreChips, StatusBadge } from '../components/ui';

export function CommentThread({ comicId }: { comicId: string | null }) {
  const { t } = useI18n();
  const { db, user, update, userById, notify } = useStore();
  const [text, setText] = useState('');
  const [spoiler, setSpoiler] = useState(false);
  const [revealed, setRevealed] = useState<Set<string>>(new Set());
  const [replyTo, setReplyTo] = useState<string | null>(null);

  const comments = db.comments
    .filter((c) => c.comicId === comicId)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const roots = comments.filter((c) => !c.parentId);
  const repliesOf = (id: string) => comments.filter((c) => c.parentId === id).reverse();

  const post = () => {
    if (!user || !text.trim()) return;
    const parent = replyTo ? db.comments.find((c) => c.id === replyTo) : null;
    update((d) => ({
      ...d,
      comments: [...d.comments, {
        id: uid(), userId: user.id, comicId, parentId: replyTo,
        text: text.trim(), spoiler, likes: [], createdAt: new Date().toISOString(),
      }],
    }));
    if (parent && parent.userId !== user.id)
      notify(parent.userId, 'reply', user.displayName, text.trim().slice(0, 90),
        comicId ? `/comic/${db.comics.find((c) => c.id === comicId)?.slug}` : '/community');
    setText(''); setSpoiler(false); setReplyTo(null);
  };

  const toggleLike = (id: string) => {
    if (!user) return;
    update((d) => ({
      ...d,
      comments: d.comments.map((c) => c.id === id
        ? { ...c, likes: c.likes.includes(user.id) ? c.likes.filter((l) => l !== user.id) : [...c.likes, user.id] }
        : c),
    }));
  };

  const renderComment = (c: typeof comments[number], depth = 0) => {
    const author = userById(c.userId);
    const hidden = c.spoiler && !revealed.has(c.id);
    return (
      <div key={c.id} className={depth ? 'ms-10 mt-3' : 'mt-4'}>
        <div className="glass rounded-2xl p-4">
          <div className="flex items-center gap-2.5">
            {author && <Avatar user={author} size={32} />}
            <div className="leading-tight">
              <div className="font-bold text-sm">{author?.displayName || 'Reader'}</div>
              <div className="text-[11px] text-aw-muted">{new Date(c.createdAt).toLocaleDateString()}</div>
            </div>
            {c.spoiler && <span className="ms-auto text-[10px] font-bold px-2 py-0.5 rounded-full bg-rose-500/15 text-rose-300 border border-rose-400/30">{t('spoiler')}</span>}
          </div>
          {hidden ? (
            <button className="mt-3 text-sm text-aw-pink font-semibold" onClick={() => setRevealed(new Set(revealed).add(c.id))}>
              {t('showSpoiler')}
            </button>
          ) : (
            <p className="mt-2.5 text-sm leading-relaxed whitespace-pre-wrap">{c.text}</p>
          )}
          <div className="flex items-center gap-4 mt-3 text-xs font-semibold text-aw-muted">
            <button onClick={() => toggleLike(c.id)} className={`flex items-center gap-1 hover:text-aw-pink transition ${user && c.likes.includes(user.id) ? 'text-aw-pink' : ''}`}>
              <Heart size={14} className={user && c.likes.includes(user.id) ? 'fill-aw-pink' : ''} />{c.likes.length}
            </button>
            {user && depth === 0 && (
              <button onClick={() => setReplyTo(replyTo === c.id ? null : c.id)} className="hover:text-white transition">{t('reply')}</button>
            )}
          </div>
        </div>
        {repliesOf(c.id).map((r) => renderComment(r, depth + 1))}
      </div>
    );
  };

  return (
    <div>
      {user ? (
        <div className="glass rounded-2xl p-4">
          {replyTo && <p className="text-xs text-aw-cyan font-semibold mb-2">{t('reply')}…</p>}
          <textarea value={text} onChange={(e) => setText(e.target.value)} rows={3}
            placeholder={comicId ? t('writeComment') : t('startDiscussion')} className="field resize-none" />
          <div className="flex items-center gap-3 mt-3">
            <label className="flex items-center gap-1.5 text-sm text-aw-muted cursor-pointer">
              <input type="checkbox" checked={spoiler} onChange={(e) => setSpoiler(e.target.checked)} className="accent-pink-500" />
              {t('spoiler')}
            </label>
            <div className="flex-1" />
            <button onClick={post} disabled={!text.trim()}
              className="grad-btn text-white font-bold px-5 py-2 rounded-full disabled:opacity-40">{t('post')}</button>
          </div>
        </div>
      ) : (
        <Link to="/auth" className="glass rounded-2xl p-4 block text-center font-semibold text-aw-purple">{t('loginToComment')}</Link>
      )}
      {roots.map((c) => renderComment(c))}
      {!roots.length && <p className="text-aw-muted text-sm mt-4 text-center">{t('noResults')}</p>}
    </div>
  );
}

export default function ComicDetail() {
  const { slug } = useParams();
  const { t, lang } = useI18n();
  const { db, user, comicBySlug, chaptersOf, toggleLibrary, toggleFollow, update } = useStore();
  const navigate = useNavigate();
  const [asc, setAsc] = useState(false);
  const [chQuery, setChQuery] = useState('');
  const [copied, setCopied] = useState(false);
  const [reported, setReported] = useState(false);
  const [myRating, setMyRating] = useState(0);
  const [reviewText, setReviewText] = useState('');

  const comic = slug ? comicBySlug(slug) : undefined;
  const chapters = useMemo(() => (comic ? chaptersOf(comic.id) : []), [comic, chaptersOf]);
  const shownChapters = useMemo(() => {
    let list = [...chapters];
    if (chQuery.trim()) list = list.filter((c) =>
      String(c.number).includes(chQuery.trim()) || c.title.toLowerCase().includes(chQuery.trim().toLowerCase()));
    return asc ? list : list.reverse();
  }, [chapters, asc, chQuery]);

  if (!comic || !comic.published) {
    return <div className="pt-16"><EmptyState title={t('notFound')} hint={t('goHome')} /></div>;
  }

  const progress = user ? db.progress.find((p) => p.userId === user.id && p.comicId === comic.id) : undefined;
  const progressChapter = progress ? chapters.find((c) => c.id === progress.chapterId) : undefined;
  const inLib = user && db.library.find((e) => e.userId === user.id && e.comicId === comic.id);
  const following = user && db.follows.some((f) => f.userId === user.id && f.comicId === comic.id);
  const readChapterIds = new Set(user ? db.history.filter((h) => h.userId === user.id).map((h) => h.chapterId) : []);
  const reviews = db.reviews.filter((r) => r.comicId === comic.id)
    .sort((a, b) => +new Date(b.createdAt) - +new Date(a.createdAt));
  const related = db.comics.filter((c) => c.published && c.id !== comic.id &&
    c.genres.some((g) => comic.genres.includes(g))).slice(0, 6);
  const title = lang === 'fa' ? comic.titleFa : comic.title;

  const share = async () => {
    const url = window.location.href;
    try {
      if (navigator.share) await navigator.share({ title: comic.title, url });
      else { await navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 2000); }
    } catch { /* user cancelled */ }
  };

  const report = () => {
    if (!user) { navigate('/auth'); return; }
    update((d) => ({
      ...d,
      reports: [{ id: uid(), userId: user.id, target: `comic:${comic.slug}`, reason: 'Reported from comic page', status: 'open' as const, createdAt: new Date().toISOString() }, ...d.reports],
    }));
    setReported(true);
  };

  const postReview = () => {
    if (!user || !myRating) return;
    update((d) => {
      const rest = d.reviews.filter((r) => !(r.userId === user.id && r.comicId === comic.id));
      const next = [...rest, { id: uid(), userId: user.id, comicId: comic.id, rating: myRating, text: reviewText.trim(), createdAt: new Date().toISOString() }];
      const mine = next.filter((r) => r.comicId === comic.id);
      const avg = mine.reduce((s, r) => s + r.rating, 0) / mine.length;
      return {
        ...d, reviews: next,
        comics: d.comics.map((c) => c.id === comic.id
          ? { ...c, rating: Math.round(((c.rating * c.ratingCount + avg) / (c.ratingCount + 1)) * 10) / 10, ratingCount: c.ratingCount + 1 }
          : c),
      };
    });
    setReviewText('');
  };

  return (
    <div className="pt-4 sm:pt-6 min-w-0">
      <div className="relative rounded-[2rem] overflow-hidden">
        <Cover comic={comic} className="w-full h-44 sm:h-56 md:h-72" />
        <div className="absolute inset-0 bg-gradient-to-t from-aw-bg via-aw-bg/40 to-transparent" />
      </div>

      <div className="flex flex-col md:flex-row gap-4 sm:gap-6 -mt-20 sm:-mt-24 md:-mt-32 relative px-1 sm:px-2 md:px-6">
        <Cover comic={comic} className="w-32 sm:w-40 md:w-52 aspect-[2/3] rounded-3xl shadow-card shrink-0 border border-aw-purple/30" />
        <div className="flex-1 pt-2 md:pt-36">
          <div className="flex items-center gap-2 flex-wrap">
            <span className="text-[11px] font-black tracking-[.2em] px-2.5 py-1 rounded-full grad-btn text-white uppercase">{comic.type}</span>
            <StatusBadge status={comic.status} />
            <span className="text-sm text-aw-muted flex items-center gap-1"><Eye size={14} />{fmtNum(comic.views)} {t('views')}</span>
          </div>
          <h1 className="page-title mt-2">{title}</h1>
          {lang === 'fa' && <p className="text-aw-muted font-semibold">{comic.title}</p>}
          {comic.altTitles.length > 0 && <p className="text-sm text-aw-muted/80">{comic.altTitles.join(' · ')}</p>}
          <div className="flex items-center gap-2 mt-3">
            <span className="flex text-amber-300">
              {Array.from({ length: 5 }, (_, i) => (
                <Star key={i} size={17} className={i < Math.round(comic.rating) ? 'fill-amber-300' : 'opacity-30'} />
              ))}
            </span>
            <b>{comic.rating.toFixed(1)}</b>
            <span className="text-aw-muted text-sm">({fmtNum(comic.ratingCount)})</span>
          </div>
          <div className="mt-4"><GenreChips genres={comic.genres} /></div>
          <p className="text-aw-muted leading-relaxed mt-4 max-w-3xl">
            {lang === 'fa' ? comic.descriptionFa : comic.description}
          </p>
          <dl className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-5 max-w-2xl text-sm">
            {[
              [t('author'), comic.author], [t('artist'), comic.artist],
              [t('year'), String(comic.year || '—')], [t('chapters'), String(chapters.length)],
            ].map(([k, v]) => (
              <div key={k} className="glass rounded-2xl px-3.5 py-2.5">
                <dt className="text-[11px] text-aw-muted font-bold">{k}</dt>
                <dd className="font-bold truncate">{v}</dd>
              </div>
            ))}
          </dl>

          <div className="flex flex-wrap gap-2.5 mt-6 [&>*]:min-h-11">
            {chapters.length > 0 && (
              <Link to={`/read/${comic.slug}/${(progressChapter || chapters[0]).id}`}
                className="grad-btn text-white font-black px-6 py-3 rounded-full flex items-center gap-2 shadow-glow">
                <Play size={17} className="fill-white" />
                {progressChapter ? `${t('continueReading')} · ${chapterUnitLabel(progressChapter.unit, lang)} ${progressChapter.number}` : t('startReading')}
              </Link>
            )}
            {user ? (
              <>
                <FancySelect className="w-auto min-w-[10rem] font-bold" value={inLib ? inLib.status : ''} ariaLabel={t('addLibrary')}
                  onChange={(v) => { if (v) toggleLibrary(comic.id, v as LibraryStatus); }}
                  options={[{ value: '', label: t('addLibrary') }, { value: 'reading', label: t('reading') }, { value: 'planned', label: t('planned') }, { value: 'paused', label: t('paused') }, { value: 'completed', label: t('completed') }, { value: 'favorite', label: t('favorite') }, { value: 'dropped', label: t('dropped') }]} />
                {inLib && (
                  <button onClick={() => toggleLibrary(comic.id, inLib.status)}
                    className="glass font-bold px-4 py-3 rounded-full text-aw-pink flex items-center gap-1.5">
                    <Bookmark size={16} className="fill-aw-pink" />{t('inLibrary')}
                  </button>
                )}
                <button onClick={() => toggleFollow(comic.id)}
                  className={`glass font-bold px-5 py-3 rounded-full flex items-center gap-2 ${following ? 'text-aw-cyan border-aw-cyan/50' : ''}`}>
                  {following ? <BellRing size={16} /> : <Bell size={16} />}{t(following ? 'following' : 'follow')}
                </button>
              </>
            ) : (
              <Link to="/auth" className="glass font-bold px-6 py-3 rounded-full">{t('login')}</Link>
            )}
            <button onClick={() => void share()} className="glass font-bold px-5 py-3 rounded-full flex items-center gap-2">
              {copied ? <Check size={16} className="text-emerald-300" /> : <Share2 size={16} />}
              {copied ? t('copied') : t('share')}
            </button>
            <button onClick={report} className="glass font-bold px-4 py-3 rounded-full flex items-center gap-2 text-aw-muted">
              <Flag size={15} />{reported ? t('reportSent') : t('report')}
            </button>
          </div>
        </div>
      </div>

      <div className="grid lg:grid-cols-[minmax(0,1fr)_380px] gap-8 mt-10 sm:mt-12 px-0 sm:px-1">
        <section>
          <div className="flex items-center justify-between flex-wrap gap-3">
            <h2 className="section-title flex items-center gap-2">
              <span className="w-1.5 h-6 rounded-full grad-btn inline-block" />{t('chapters')} ({chapters.length})
            </h2>
            <div className="flex items-center gap-2">
              <label className="flex items-center gap-1.5 field !w-auto !py-2 flex-1 sm:flex-none min-w-0">
                <Search size={14} className="text-aw-muted" />
                <input value={chQuery} onChange={(e) => setChQuery(e.target.value)}
                  placeholder={t('searchChapters')} className="bg-transparent w-full sm:w-32 min-w-0 border-0 text-base sm:text-sm" style={{ boxShadow: 'none' }} />
              </label>
              <button onClick={() => setAsc((v) => !v)} className="chip !py-2">
                {asc ? <ArrowUpNarrowWide size={14} /> : <ArrowDownWideNarrow size={14} />}
                {asc ? t('oldestFirst') : t('newestFirst')}
              </button>
            </div>
          </div>
          <div className="mt-4 space-y-2 max-h-[640px] overflow-y-auto pe-1">
            {shownChapters.map((ch) => {
              const isProgress = progress?.chapterId === ch.id;
              const read = readChapterIds.has(ch.id);
              return (
                <Link key={ch.id} to={`/read/${comic.slug}/${ch.id}`}
                  className={`glass rounded-2xl px-4 py-3.5 flex items-center gap-3 hover:border-aw-purple/60 transition ${read ? 'opacity-70' : ''}`}>
                  <span className={`w-10 h-10 grid place-items-center rounded-xl font-black shrink-0 ${isProgress ? 'grad-btn text-white' : 'bg-aw-surface'}`}>
                    {ch.number}
                  </span>
                  <span className="flex-1 min-w-0">
                    <span className="block font-bold truncate">{chapterUnitLabel(ch.unit, lang)} {ch.number}{ch.title ? ` — ${ch.title}` : ''}</span>
                    <span className="block text-xs text-aw-muted">
                      {new Date(ch.createdAt).toLocaleDateString()} · {ch.pages.length} {t('pages')}
                      {isProgress && progress ? ` · ${progress.percent}%` : ''}
                    </span>
                    {isProgress && progress && (
                      <span className="block h-1.5 rounded-full bg-aw-surface mt-2 overflow-hidden">
                        <span className="block h-full grad-btn" style={{ width: `${progress.percent}%` }} />
                      </span>
                    )}
                  </span>
                  {read && <Check size={17} className="text-emerald-300 shrink-0" />}
                </Link>
              );
            })}
            {!shownChapters.length && <EmptyState title={t('noResults')} />}
          </div>

          {related.length > 0 && (
            <section className="mt-12">
              <h2 className="text-2xl font-black flex items-center gap-2 mb-4">
                <span className="w-1.5 h-6 rounded-full grad-btn inline-block" />{t('related')}
              </h2>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6 gap-3">
                {related.map((c) => <ComicCard key={c.id} comic={c} compact />)}
              </div>
            </section>
          )}
        </section>

        <aside className="space-y-10">
          <section>
            <h2 className="text-xl font-black mb-4">{t('reviews')}</h2>
            {user ? (
              <div className="glass rounded-2xl p-4">
                <div className="flex gap-1">
                  {Array.from({ length: 5 }, (_, i) => (
                    <button key={i} onClick={() => setMyRating(i + 1)} aria-label={`${i + 1} stars`}>
                      <Star size={24} className={i < myRating ? 'text-amber-300 fill-amber-300' : 'text-aw-muted'} />
                    </button>
                  ))}
                </div>
                <textarea value={reviewText} onChange={(e) => setReviewText(e.target.value)} rows={3}
                  placeholder={t('writeReview')} className="field resize-none mt-3" />
                <button onClick={postReview} disabled={!myRating}
                  className="grad-btn text-white font-bold px-5 py-2 rounded-full mt-3 disabled:opacity-40">{t('post')}</button>
              </div>
            ) : (
              <Link to="/auth" className="glass rounded-2xl p-4 block text-center font-semibold text-aw-purple">{t('loginToComment')}</Link>
            )}
            <div className="space-y-3 mt-4">
              {reviews.map((r) => {
                const author = db.users.find((u) => u.id === r.userId);
                return (
                  <div key={r.id} className="glass rounded-2xl p-4">
                    <div className="flex items-center gap-2">
                      {author && <Avatar user={author} size={28} />}
                      <b className="text-sm">{author?.displayName || 'Reader'}</b>
                      <span className="flex text-amber-300 ms-auto">
                        {Array.from({ length: r.rating }, (_, i) => <Star key={i} size={13} className="fill-amber-300" />)}
                      </span>
                    </div>
                    {r.text && <p className="text-sm text-aw-muted mt-2 leading-relaxed">{r.text}</p>}
                  </div>
                );
              })}
            </div>
          </section>

          <section>
            <h2 className="text-xl font-black mb-4">{t('comments')}</h2>
            <CommentThread comicId={comic.id} />
          </section>
        </aside>
      </div>
    </div>
  );
}

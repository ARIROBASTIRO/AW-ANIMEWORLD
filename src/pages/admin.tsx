import { useCallback, useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  ArrowDown, ArrowUp, BarChart3, BookOpen, Crown, Eye, FileUp, Flag,
  ImagePlus, Pencil, Plus, Shield, Trash2, Users, X,
} from 'lucide-react';
import { useI18n } from '../lib/i18n';
import { useStore } from '../lib/store';
import { supabase } from '../lib/supabase';
import {
  chapterUnitFromTitle, chapterUnitLabel, fmtNum, GENRES, GENRE_FA, slugify, uid,
  type Chapter, type ChapterUnit, type Comic, type ComicStatus, type ComicType, type Role,
} from '../lib/types';
import JSZip from 'jszip';
import { Avatar, Cover, EmptyState, FancySelect, PageArt } from '../components/ui';

function Gate({ ownerOnly = false, children }: { ownerOnly?: boolean; children: React.ReactNode }) {
  const { user } = useStore();
  const { t } = useI18n();
  const allowed = ownerOnly
    ? user?.role === 'owner'
    : user && ['owner', 'admin', 'moderator'].includes(user.role);
  if (!allowed) {
    return (
      <div className="pt-16 text-center">
        <EmptyState title={t('accessDenied')} hint={t('accessDeniedHint')} />
        {!user && <Link to="/auth" className="inline-block mt-6 grad-btn text-white font-black px-8 py-3 rounded-full">{t('login')}</Link>}
      </div>
    );
  }
  return <>{children}</>;
}

const emptyComic = (): Comic => ({
  id: uid(), slug: '', title: '', titleFa: '', altTitles: [], description: '', descriptionFa: '',
  type: 'manhwa', status: 'ongoing', author: '', artist: '', genres: [], tags: [],
  year: new Date().getFullYear(), language: 'Korean', hue: Math.floor(Math.random() * 360),
  coverUrl: '', bannerUrl: '', rating: 0, ratingCount: 0, views: 0,
  featured: false, editorsPick: false, published: false,
  createdAt: new Date().toISOString(), updatedAt: new Date().toISOString(),
});

async function syncComicToSupabase(comic: Comic, isNew: boolean) {
  if (!supabase) return;
  const row = {
    id: isNew ? undefined : comic.id, slug: comic.slug, title: comic.title, title_fa: comic.titleFa,
    description: comic.description, description_fa: comic.descriptionFa, type: comic.type,
    status: comic.status, author: comic.author, artist: comic.artist, tags: comic.tags,
    release_year: comic.year, language: comic.language, hue: comic.hue,
    cover_url: comic.coverUrl || null, banner_url: comic.bannerUrl || null,
    featured: comic.featured, editors_pick: comic.editorsPick, published: comic.published,
  };
  const { error } = isNew
    ? await supabase.from('comics').insert(row)
    : await supabase.from('comics').update(row).eq('id', comic.id);
  if (error) console.error('Supabase comic sync failed', error.message);
}

export function AdminPage() {
  const { t, lang } = useI18n();
  const { db, user, update, notify, demo } = useStore();
  const [editing, setEditing] = useState<Comic | null>(null);
  const [chapterComicId, setChapterComicId] = useState('');
  const [chNumber, setChNumber] = useState('1');
  const [chTitle, setChTitle] = useState('');
  const [chUnit, setChUnit] = useState<ChapterUnit>('chapter');
  const [chPublished, setChPublished] = useState(true);
  const [pages, setPages] = useState<{ id: string; url: string; name: string; blob: Blob }[]>([]);
  const [dragOver, setDragOver] = useState(false);
  const [msg, setMsg] = useState('');
  const [msgError, setMsgError] = useState(false);
  const [savingChapter, setSavingChapter] = useState(false);
  const [saveProgress, setSaveProgress] = useState<{ done: number; total: number } | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);
  const folderRef = useRef<HTMLInputElement>(null);

  // Chapter management (delete): fetched straight from Supabase so drafts and
  // empty chapters show too, not only the published ones the store loads.
  type AdminChapter = {
    id: string; comicId: string; comicTitle: string; unit: ChapterUnit; number: number;
    title: string; published: boolean; pageCount: number; createdAt: string;
  };
  const [adminChapters, setAdminChapters] = useState<AdminChapter[] | null>(null);
  const [loadingChapters, setLoadingChapters] = useState(false);
  const [mgmtComicId, setMgmtComicId] = useState('');
  const [pendingDelete, setPendingDelete] = useState<AdminChapter | null>(null);
  const [deletingChapter, setDeletingChapter] = useState(false);
  const [delMsg, setDelMsg] = useState('');
  const [delError, setDelError] = useState(false);

  // Keep the confirmation dialog anchored to the viewport, not to the
  // admin page's scrolling/transformed layout. Lock background scrolling.
  useEffect(() => {
    if (!pendingDelete) return;
    const previousOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !deletingChapter) setPendingDelete(null);
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [pendingDelete, deletingChapter]);

  const loadAdminChapters = useCallback(async () => {
    if (demo || !supabase) return;
    setLoadingChapters(true);
    const { data, error } = await supabase.from('chapters')
      .select('id, comic_id, number, title, published, created_at, comics(title, title_fa), chapter_pages(count)')
      .order('number', { ascending: false });
    setLoadingChapters(false);
    if (error) {
      setDelError(true);
      setDelMsg(`✗ لیست فصل‌ها خوانده نشد / Could not load chapters: ${error.message}`);
      return;
    }
    setAdminChapters(((data || []) as any[]).map((ch) => ({
      id: ch.id, comicId: ch.comic_id,
      comicTitle: ch.comics?.title_fa || ch.comics?.title || '—',
      unit: chapterUnitFromTitle(ch.title),
      number: Number(ch.number), title: ch.title || '',
      published: !!ch.published,
      pageCount: ch.chapter_pages?.[0]?.count ?? 0,
      createdAt: ch.created_at,
    })));
  }, [demo]);

  useEffect(() => { void loadAdminChapters(); }, [loadAdminChapters]);

  const managedChapters: AdminChapter[] = (demo || !adminChapters
    ? db.chapters.map((c) => ({
        id: c.id, comicId: c.comicId,
        comicTitle: db.comics.find((x) => x.id === c.comicId)?.titleFa
          || db.comics.find((x) => x.id === c.comicId)?.title || '—',
        unit: c.unit || 'season', number: c.number, title: c.title, published: c.published,
        pageCount: c.pages.length, createdAt: c.createdAt,
      }))
    : adminChapters
  ).filter((c) => !mgmtComicId || c.comicId === mgmtComicId);

  const deleteChapter = async () => {
    if (!pendingDelete || deletingChapter) return;
    setDeletingChapter(true); setDelMsg(''); setDelError(false);
    try {
      if (!demo && supabase) {
        // chapter_pages rows cascade-delete with the chapter (FK on delete
        // cascade); .select() proves a row really went, since RLS would
        // otherwise silently delete nothing.
        const { data, error } = await supabase.from('chapters')
          .delete().eq('id', pendingDelete.id).select('id');
        if (error) throw new Error(error.message);
        if (!data?.length)
          throw new Error('هیچ فصلی حذف نشد؛ شاید دسترسی نداری / no chapter was deleted (permission?)');
      }
      update((d) => ({ ...d, chapters: d.chapters.filter((c) => c.id !== pendingDelete.id) }));
      setAdminChapters((prev) => prev ? prev.filter((c) => c.id !== pendingDelete.id) : prev);
      setDelMsg(`✓ فصل حذف شد: ${pendingDelete.title || pendingDelete.number} — ${pendingDelete.comicTitle}`);
      setPendingDelete(null);
    } catch (err) {
      console.error('Chapter delete failed', err);
      setDelError(true);
      setDelMsg(`✗ حذف فصل ناموفق بود / Chapter delete failed: ${err instanceof Error ? err.message : String(err)}`);
    } finally {
      setDeletingChapter(false);
    }
  };

  const sortedComics = useMemo(
    () => [...db.comics].sort((a, b) => +new Date(b.updatedAt) - +new Date(a.updatedAt)),
    [db.comics],
  );
  const openReports = db.reports.filter((r) => r.status === 'open');

  const saveComic = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing) return;
    const comic: Comic = {
      ...editing,
      slug: editing.slug || slugify(editing.title),
      titleFa: editing.titleFa || editing.title,
      descriptionFa: editing.descriptionFa || editing.description,
      updatedAt: new Date().toISOString(),
    };
    const isNew = !db.comics.some((c) => c.id === comic.id);
    update((d) => ({
      ...d,
      comics: isNew ? [comic, ...d.comics] : d.comics.map((c) => (c.id === comic.id ? comic : c)),
    }));
    if (!demo) await syncComicToSupabase(comic, isNew);
    setEditing(null);
    setMsgError(false); setMsg(`✓ ${comic.title}`);
  };

  const deleteComic = (comic: Comic) => {
    if (!confirm(`${t('delete')}: ${comic.title}?`)) return;
    update((d) => ({
      ...d,
      comics: d.comics.filter((c) => c.id !== comic.id),
      chapters: d.chapters.filter((c) => c.comicId !== comic.id),
    }));
    if (!demo && supabase) void supabase.from('comics').delete().eq('id', comic.id);
  };

  const addFiles = async (files: FileList | File[]) => {
    const IMG = /\.(jpe?g|png|webp|avif|gif)$/i;
    const collected: { name: string; blob: Blob }[] = [];
    for (const file of [...files]) {
      if (/\.(zip|cbz)$/i.test(file.name)) {
        try {
          const zip = await JSZip.loadAsync(file);
          const entries = Object.values(zip.files)
            .filter((e) => !e.dir && IMG.test(e.name) && !e.name.includes('__MACOSX'));
          for (const e of entries) {
            collected.push({ name: e.name.split('/').pop() || e.name, blob: await e.async('blob') });
          }
        } catch { setMsgError(true); setMsg('ZIP خوانده نشد / Could not read ZIP'); }
      } else if (file.type.startsWith('image/') || IMG.test(file.name)) {
        collected.push({ name: file.name, blob: file });
      }
    }
    // Natural numeric sort: 001, 002, ... 010
    collected.sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    const loaded = await Promise.all(collected.map(({ name, blob }) => new Promise<{ id: string; url: string; name: string; blob: Blob }>((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve({ id: uid(), url: String(reader.result), name, blob });
      reader.onerror = () => reject(new Error(`فایل ${name} خوانده نشد / Could not read ${name}`));
      reader.readAsDataURL(blob);
    })));
    if (loaded.length) setPages((prev) => [...prev, ...loaded]);
  };

  const addDropped = async (dt: DataTransfer) => {
    const files: File[] = [];
    const walk = async (entry: any): Promise<void> => {
      if (!entry) return;
      if (entry.isFile) {
        await new Promise<void>((res) => entry.file((f: File) => { files.push(f); res(); }, () => res()));
      } else if (entry.isDirectory) {
        const reader = entry.createReader();
        let batch: any[] = [];
        do {
          batch = await new Promise<any[]>((res) => reader.readEntries(res, () => res([])));
          for (const e of batch) await walk(e);
        } while (batch.length);
      }
    };
    const entries = [...dt.items].map((i) => (i as any).webkitGetAsEntry?.()).filter(Boolean);
    if (entries.length) { for (const e of entries) await walk(e); }
    else files.push(...dt.files);
    void addFiles(files);
  };

  const movePage = (i: number, delta: number) => {
    setPages((prev) => {
      const next = [...prev];
      const j = i + delta;
      if (j < 0 || j >= next.length) return prev;
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
  };

  const saveChapter = async (e: FormEvent) => {
    e.preventDefault();
    const numberText = chNumber.trim().replace(',', '.');
    const number = Number(numberText);
    if (!numberText || !Number.isFinite(number) || number < 0) {
      setMsgError(true);
      setMsg('شماره‌ی چپتر معتبر نیست / Enter a valid chapter number.');
      return;
    }
    const comic = db.comics.find((c) => c.id === chapterComicId) || sortedComics[0];
    if (!comic || !pages.length || savingChapter) return;
    const title = chTitle.trim() ? `${chapterUnitLabel(chUnit, 'fa')} ${number} — ${chTitle.trim()}` : `${chapterUnitLabel(chUnit, 'fa')} ${number}`;
    setSavingChapter(true); setMsg(''); setMsgError(false);
    setSaveProgress({ done: 0, total: pages.length });
    // Never let a request hang forever behind a «Saving…» button.
    const withTimeout = async <T,>(p: PromiseLike<T>, ms: number, label: string): Promise<T> => {
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        return await Promise.race([
          Promise.resolve(p),
          new Promise<never>((_, reject) => {
            timer = setTimeout(() => reject(new Error(`${label}: زمان درخواست تمام شد، اینترنت را چک کن و دوباره تلاش کن / request timed out`)), ms);
          }),
        ]);
      } finally { if (timer) clearTimeout(timer); }
    };
    try {
      let chapterId = uid();
      const savedPages = pages.map((pg) => ({ id: pg.id, url: pg.url }));
      if (!demo && supabase) {
        const sb = supabase;
        // chapters has unique(comic_id, number): a previous interrupted upload
        // leaves an unpublished empty chapter that would make every retry fail
        // with a duplicate-key error. Resume that row instead of inserting.
        const { data: existing, error: existError } = await withTimeout(
          sb.from('chapters').select('id, published, chapter_pages(count)')
            .eq('comic_id', comic.id).eq('number', number).maybeSingle(),
          30_000, 'بررسی فصل موجود');
        if (existError) throw new Error(existError.message);
        let createdChapter = false;
        if (existing) {
          const existingPages = (existing as any).chapter_pages?.[0]?.count ?? 0;
          if (existingPages > 0)
            throw new Error(`این شماره قبلاً با ${existingPages} صفحه وجود دارد؛ اول از «مدیریت فصل‌ها» حذفش کن / this number already exists with ${existingPages} pages; delete it in chapter management first`);
          chapterId = existing.id;
          const { error: titleError } = await withTimeout(
            sb.from('chapters').update({ title, published: false }).eq('id', chapterId),
            30_000, 'به‌روزرسانی فصل');
          if (titleError) throw new Error(titleError.message);
        } else {
          // Insert unpublished first; publish only after every page is verified.
          const { data, error } = await withTimeout(
            sb.from('chapters').insert({ comic_id: comic.id, number, title, published: false })
              .select('id').single(),
            30_000, 'ساخت فصل');
          if (error || !data) throw new Error(error?.message || 'chapter insert failed');
          chapterId = data.id;
          createdChapter = true;
        }
        try {
          // Upload page binaries to Storage with limited parallelism, one
          // automatic retry per page, a timeout per page, and live progress —
          // sequential uploads of 30+ pages on mobile looked like a hang.
          // upsert:true makes resuming an interrupted upload safe.
          const uploadedPaths: string[] = new Array(pages.length);
          let doneCount = 0;
          let nextIndex = 0;
          const uploadOne = async (i: number) => {
            const pg = pages[i];
            const ext = (pg.name.match(/\.([a-z0-9]+)$/i)?.[1] || 'webp').toLowerCase();
            const storagePath = `${comic.id}/${chapterId}/${String(i + 1).padStart(4, '0')}.${ext}`;
            const contentType = pg.blob.type || (ext === 'jpg' ? 'image/jpeg' : `image/${ext}`);
            let lastError: Error | null = null;
            for (let attempt = 0; attempt < 2; attempt++) {
              try {
                const { error: uploadError } = await withTimeout(
                  sb.storage.from('pages').upload(storagePath, pg.blob, { contentType, upsert: true }),
                  90_000, `آپلود صفحه ${i + 1}`);
                if (uploadError) throw new Error(uploadError.message);
                lastError = null;
                break;
              } catch (err) {
                lastError = err instanceof Error ? err : new Error(String(err));
                if (attempt === 0) await new Promise((r) => setTimeout(r, 1000));
              }
            }
            if (lastError) throw new Error(`آپلود صفحه ${i + 1} ناموفق بود: ${lastError.message}`);
            uploadedPaths[i] = storagePath;
            const { data: publicUrl } = sb.storage.from('pages').getPublicUrl(storagePath);
            savedPages[i] = { id: pg.id, url: publicUrl.publicUrl };
            doneCount += 1;
            setSaveProgress({ done: doneCount, total: pages.length });
          };
          const workers = Array.from({ length: Math.min(4, pages.length) }, async () => {
            while (nextIndex < pages.length) {
              const i = nextIndex;
              nextIndex += 1;
              await uploadOne(i);
            }
          });
          await Promise.all(workers);
          // Clear any partial page rows from an earlier attempt, then insert
          // fresh rows in batches and verify the exact count before publishing.
          const { error: clearError } = await withTimeout(
            sb.from('chapter_pages').delete().eq('chapter_id', chapterId),
            30_000, 'پاک‌کردن صفحه‌های قبلی');
          if (clearError) throw new Error(clearError.message);
          const rows = savedPages.map((pg, i) => ({ chapter_id: chapterId, image_url: pg.url, storage_path: uploadedPaths[i], sort_order: i }));
          for (let start = 0; start < rows.length; start += 20) {
            const { error: pageError } = await withTimeout(
              sb.from('chapter_pages').insert(rows.slice(start, start + 20)),
              30_000, 'ذخیره‌ی صفحه‌ها');
            if (pageError) throw new Error(pageError.message);
          }
          const { count, error: countError } = await withTimeout(
            sb.from('chapter_pages').select('id', { count: 'exact', head: true }).eq('chapter_id', chapterId),
            30_000, 'شمارش صفحه‌ها');
          if (countError) throw new Error(countError.message);
          if (count !== pages.length)
            throw new Error(`فقط ${count ?? 0} از ${pages.length} صفحه ذخیره شد / only ${count ?? 0} of ${pages.length} pages saved`);
          if (chPublished) {
            const { error: pubError } = await withTimeout(
              sb.from('chapters').update({ published: true }).eq('id', chapterId),
              30_000, 'انتشار فصل');
            if (pubError) throw new Error(pubError.message);
          }
        } catch (err) {
          // Roll back only a chapter created in this attempt. A resumed chapter
          // stays unpublished so the next retry continues it instead of hitting
          // the unique-number wall; uploaded files are kept for that resume.
          if (createdChapter) {
            try {
              await withTimeout(sb.from('chapters').delete().eq('id', chapterId), 15_000, 'حذف فصل نیمه‌کاره');
            } catch { /* surfaced via the original error below */ }
          }
          throw err;
        }
      }
      const chapter: Chapter = {
        id: chapterId, comicId: comic.id, unit: chUnit, number, title,
        pages: savedPages,
        published: chPublished, views: 0, createdAt: new Date().toISOString(),
      };
      update((d) => ({
        ...d,
        chapters: [...d.chapters.filter((c) => c.id !== chapter.id), chapter],
        comics: d.comics.map((c) => c.id === comic.id ? { ...c, updatedAt: new Date().toISOString() } : c),
      }));
      if (chPublished) {
        db.follows.filter((f) => f.comicId === comic.id).forEach((f) => {
          if (localStorage.getItem('aw-chapter-alerts') !== '0' || f.userId !== user?.id)
            notify(f.userId, 'chapter', comic.title, `${chapterUnitLabel(chUnit, lang)} ${number}`, `/read/${comic.slug}/${chapter.id}`);
        });
      }
      setPages([]); setChTitle(''); setChNumber(String(number + 1));
      void loadAdminChapters();
      setMsg(`✓ ${comic.title} — ${chapterUnitLabel(chUnit, lang)} ${number} (${chapter.pages.length} ${t('pages')})`);
    } catch (err) {
      console.error('Chapter save failed', err);
      setMsgError(true);
      setMsg(`✗ ذخیره‌ی فصل ناموفق بود و چیزی منتشر نشد؛ صفحه‌ها هنوز اینجان، دوباره تلاش کن. / Chapter save failed, nothing was published; your pages are still here, try again. (${err instanceof Error ? err.message : String(err)})`);
    } finally {
      setSavingChapter(false);
      setSaveProgress(null);
    }
  };

  return (
    <Gate>
      <div className="pt-8">
        <h1 className="page-title flex items-center gap-3">
          <Shield className="text-aw-purple" size={32} />{t('admin')} <span className="grad-text">AW</span>
        </h1>
        {msg && <p className={`mt-4 font-bold ${msgError ? 'text-rose-300' : 'text-emerald-300'}`}>{msg}</p>}

        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-7">
          {[
            [t('comics'), db.comics.length], [t('totalChapters'), db.chapters.length],
            [t('users'), db.users.length], [t('reports'), openReports.length],
          ].map(([label, value]) => (
            <div key={String(label)} className="glass rounded-3xl p-5 text-center">
              <div className="text-3xl font-black grad-text">{value}</div>
              <div className="text-xs text-aw-muted font-bold mt-1">{label}</div>
            </div>
          ))}
        </div>

        {/* Comic management */}
        <section className="mt-10">
          <div className="flex items-center justify-between">
            <h2 className="text-2xl font-black">{t('comics')}</h2>
            <button onClick={() => setEditing(emptyComic())}
              className="grad-btn text-white font-bold px-5 py-2.5 rounded-full flex items-center gap-1.5 shadow-glow">
              <Plus size={16} />{t('newComic')}
            </button>
          </div>

          {editing && (
            <form onSubmit={saveComic} className="glass rounded-3xl p-4 sm:p-6 mt-5 grid md:grid-cols-2 gap-3 sm:gap-4">
              <input required value={editing.title} onChange={(e) => setEditing({ ...editing, title: e.target.value })}
                placeholder={`${t('title')} (EN)`} className="field" />
              <input value={editing.titleFa} onChange={(e) => setEditing({ ...editing, titleFa: e.target.value })}
                placeholder={`${t('title')} (FA)`} className="field" />
              <input value={editing.author} onChange={(e) => setEditing({ ...editing, author: e.target.value })}
                placeholder={t('author')} className="field" />
              <input value={editing.artist} onChange={(e) => setEditing({ ...editing, artist: e.target.value })}
                placeholder={t('artist')} className="field" />
              <FancySelect value={editing.type} onChange={(v) => setEditing({ ...editing, type: v as ComicType })}
                options={[{ value: 'manhwa', label: t('manhwa') }, { value: 'manga', label: t('manga') }]} />
              <FancySelect value={editing.status} onChange={(v) => setEditing({ ...editing, status: v as ComicStatus })}
                options={[{ value: 'ongoing', label: t('ongoing') }, { value: 'completed', label: t('completed') }, { value: 'hiatus', label: t('hiatus') }]} />
              <input type="number" value={editing.year} onChange={(e) => setEditing({ ...editing, year: Number(e.target.value) })}
                placeholder={t('year')} className="field" />
              <div className="flex gap-3 items-start">
                <label className="relative shrink-0 w-24 aspect-[3/4] rounded-2xl border-2 border-dashed border-aw-purple/40 hover:border-aw-purple/80 cursor-pointer overflow-hidden grid place-items-center text-center">
                  {editing.coverUrl
                    ? <img src={editing.coverUrl} alt="cover" className="absolute inset-0 w-full h-full object-cover" />
                    : <span className="text-xs text-aw-muted font-bold px-2">آپلود کاور<br />Upload cover</span>}
                  <input type="file" accept="image/*" hidden onChange={(e) => {
                    const f = e.target.files?.[0]; if (!f) return;
                    const r = new FileReader();
                    r.onload = () => setEditing((prev) => prev ? { ...prev, coverUrl: String(r.result) } : prev);
                    r.readAsDataURL(f); e.target.value = '';
                  }} />
                </label>
                <div className="flex-1 space-y-2">
                  <input value={editing.coverUrl.startsWith('data:') ? '' : editing.coverUrl}
                    onChange={(e) => setEditing({ ...editing, coverUrl: e.target.value })}
                    placeholder={t('coverUrl')} className="field" dir="ltr" />
                  {editing.coverUrl && (
                    <button type="button" className="chip" onClick={() => setEditing({ ...editing, coverUrl: '' })}>
                      حذف کاور / Remove cover
                    </button>
                  )}
                </div>
              </div>
              <textarea value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })}
                placeholder={`${t('description')} (EN)`} rows={3} className="field resize-none md:col-span-2" />
              <textarea value={editing.descriptionFa} onChange={(e) => setEditing({ ...editing, descriptionFa: e.target.value })}
                placeholder={`${t('description')} (FA)`} rows={3} className="field resize-none md:col-span-2" />
              <div className="md:col-span-2">
                <div className="text-sm font-bold text-aw-muted mb-2">{t('genresLabel')}</div>
                <div className="flex flex-wrap gap-1.5">
                  {GENRES.map((g) => (
                    <button type="button" key={g}
                      onClick={() => setEditing({
                        ...editing,
                        genres: editing.genres.includes(g)
                          ? editing.genres.filter((x) => x !== g) : [...editing.genres, g],
                      })}
                      className={`chip ${editing.genres.includes(g) ? 'active' : ''}`}>
                      {lang === 'fa' ? GENRE_FA[g] : g}
                    </button>
                  ))}
                </div>
              </div>
              <div className="flex flex-wrap gap-5 md:col-span-2 text-sm font-semibold">
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editing.published} className="accent-purple-500"
                    onChange={(e) => setEditing({ ...editing, published: e.target.checked })} />{t('published')}
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editing.featured} className="accent-purple-500"
                    onChange={(e) => setEditing({ ...editing, featured: e.target.checked })} />{t('featured')}
                </label>
                <label className="flex items-center gap-2 cursor-pointer">
                  <input type="checkbox" checked={editing.editorsPick} className="accent-purple-500"
                    onChange={(e) => setEditing({ ...editing, editorsPick: e.target.checked })} />{t('editorsPick')}
                </label>
              </div>
              <div className="flex gap-2 md:col-span-2">
                <button className="grad-btn text-white font-black px-7 py-3 rounded-full shadow-glow">{t('save')}</button>
                <button type="button" onClick={() => setEditing(null)} className="glass font-bold px-6 py-3 rounded-full">{t('cancel')}</button>
              </div>
            </form>
          )}

          <div className="space-y-2.5 mt-5">
            {sortedComics.map((comic) => (
              <div key={comic.id} className="glass rounded-2xl p-3 flex items-center gap-4">
                <Cover comic={comic} className="w-11 h-16 rounded-lg shrink-0" />
                <div className="flex-1 min-w-0">
                  <Link to={`/comic/${comic.slug}`} className="font-black hover:text-aw-purple transition truncate block">
                    {lang === 'fa' ? comic.titleFa : comic.title}
                  </Link>
                  <div className="text-xs text-aw-muted uppercase">
                    {comic.type} · {db.chapters.filter((c) => c.comicId === comic.id).length} {t('chapters')} ·{' '}
                    {comic.published ? t('published') : t('draft')}
                  </div>
                </div>
                <button onClick={() => update((d) => ({
                  ...d,
                  comics: d.comics.map((c) => c.id === comic.id ? { ...c, published: !c.published } : c),
                }))} className="chip hidden sm:inline-flex">
                  {comic.published ? t('draft') : t('publish')}
                </button>
                <button onClick={() => setEditing({ ...comic })} className="grid place-items-center min-w-10 min-h-10 hover:text-aw-purple" aria-label={t('edit')}><Pencil size={17} /></button>
                <button onClick={() => deleteComic(comic)} className="p-2 text-rose-300" aria-label={t('delete')}><Trash2 size={17} /></button>
              </div>
            ))}
          </div>
        </section>

        {/* Chapter upload center */}
        <section className="mt-12">
          <h2 className="text-2xl font-black flex items-center gap-2">
            <FileUp className="text-aw-purple" />{t('uploadChapter')}
          </h2>
          <form onSubmit={saveChapter} className="glass rounded-3xl p-4 sm:p-6 mt-5 space-y-4">
            <div className="grid sm:grid-cols-2 md:grid-cols-4 gap-3">
              <FancySelect value={chapterComicId} onChange={setChapterComicId} ariaLabel={t('comics')}
                options={[{ value: '', label: `${t('comics')}…` }, ...sortedComics.map((c) => ({ value: c.id, label: c.title }))]} />
              <FancySelect value={chUnit} onChange={(v) => setChUnit(v as ChapterUnit)} ariaLabel="نوع انتشار"
                options={[{ value: 'chapter', label: lang === 'fa' ? 'چپتر' : 'Chapter' },
                  { value: 'season', label: lang === 'fa' ? 'فصل' : 'Season' }]} />
              <input type="text" inputMode="decimal" value={chNumber}
                onChange={(e) => setChNumber(e.target.value)}
                placeholder={t('chapterNumber')} className="field" required />
              <input value={chTitle} onChange={(e) => setChTitle(e.target.value)}
                placeholder={t('chapterTitle')} className="field" />
            </div>

            <div
              onDragOver={(e) => { e.preventDefault(); setDragOver(true); }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); void addDropped(e.dataTransfer); }}
              onClick={() => fileRef.current?.click()}
              className={`rounded-3xl border-2 border-dashed p-10 text-center cursor-pointer transition ${
                dragOver ? 'border-aw-pink bg-aw-pink/10' : 'border-aw-purple/40 hover:border-aw-purple/80'}`}>
              <ImagePlus className="mx-auto text-aw-purple" size={40} />
              <p className="font-bold mt-3">{t('dropPages')}</p>
              <p className="text-xs text-aw-muted mt-1">JPEG · PNG · WebP · AVIF · ZIP · CBZ · Folder — 001, 002, 003…</p>
              <button type="button" className="chip mt-3" onClick={(e) => { e.stopPropagation(); folderRef.current?.click(); }}>
                انتخاب پوشه / Select folder
              </button>
              <input ref={folderRef} type="file" hidden multiple
                {...({ webkitdirectory: '' } as any)}
                onChange={(e) => { if (e.target.files) void addFiles(e.target.files); e.target.value = ''; }} />
              <input ref={fileRef} type="file" accept="image/*,.zip,.cbz" multiple hidden
                onChange={(e) => { if (e.target.files) addFiles(e.target.files); e.target.value = ''; }} />
            </div>

            {pages.length > 0 && (
              <div>
                <div className="text-sm font-bold text-aw-muted mb-2">
                  {t('preview')}: {pages.length} {t('pages')}
                </div>
                <div className="grid grid-cols-3 sm:grid-cols-5 md:grid-cols-8 gap-2.5">
                  {pages.map((p, i) => (
                    <div key={p.id} className="relative group">
                      <PageArt url={p.url} className="w-full aspect-[3/4] object-cover rounded-xl" />
                      <span className="absolute top-1 start-1 bg-black/70 text-white text-[10px] font-bold px-1.5 py-0.5 rounded-full">{i + 1}</span>
                      <div className="absolute inset-x-1 bottom-1 flex justify-between opacity-0 group-hover:opacity-100 transition">
                        <button type="button" onClick={() => movePage(i, -1)} className="bg-black/70 rounded-full p-1" aria-label={t('moveUp')}><ArrowUp size={12} /></button>
                        <button type="button" onClick={() => setPages(pages.filter((x) => x.id !== p.id))} className="bg-rose-600/80 rounded-full p-1" aria-label={t('remove')}><X size={12} /></button>
                        <button type="button" onClick={() => movePage(i, 1)} className="bg-black/70 rounded-full p-1" aria-label={t('moveDown')}><ArrowDown size={12} /></button>
                      </div>
                      <div className="text-[10px] text-aw-muted truncate mt-1">{p.name}</div>
                    </div>
                  ))}
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4">
              <label className="flex items-center gap-2 cursor-pointer text-sm font-semibold">
                <input type="checkbox" checked={chPublished} onChange={(e) => setChPublished(e.target.checked)} className="accent-purple-500" />
                {t('publish')}
              </label>
              <button disabled={!pages.length || savingChapter} className="grad-btn text-white font-black px-7 py-3 rounded-full shadow-glow disabled:opacity-40">
                {savingChapter
                  ? `در حال آپلود صفحه‌ها ${saveProgress ? `${saveProgress.done}/${saveProgress.total}` : ''}… / Uploading pages ${saveProgress ? `${saveProgress.done}/${saveProgress.total}` : ''}…`
                  : chPublished ? t('publish') : t('draft')}
              </button>
            </div>
          </form>
        </section>

        {/* Chapter management */}
        <section className="mt-12">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-2xl font-black flex items-center gap-2">
              <BookOpen className="text-aw-purple" />مدیریت فصل‌ها
              <span className="text-sm text-aw-muted font-bold">Chapter management</span>
            </h2>
            <button type="button" onClick={() => void loadAdminChapters()} disabled={loadingChapters}
              className="chip disabled:opacity-40">
              {loadingChapters ? 'در حال خواندن…' : 'به‌روزرسانی لیست / Refresh'}
            </button>
          </div>
          <div className="mt-4 max-w-sm">
            <FancySelect value={mgmtComicId} onChange={setMgmtComicId} ariaLabel={t('comics')}
              options={[{ value: '', label: 'همه‌ی اثرها / All comics' },
                ...sortedComics.map((c) => ({ value: c.id, label: c.title }))]} />
          </div>
          {delMsg && !pendingDelete && (
            <p className={`mt-4 font-bold ${delError ? 'text-rose-300' : 'text-emerald-300'}`}>{delMsg}</p>
          )}
          <div className="space-y-2.5 mt-4">
            {managedChapters.map((ch) => (
              <div key={ch.id} className="glass rounded-2xl p-3 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <b className="truncate block">{ch.title || `${chapterUnitLabel(ch.unit, lang)} ${ch.number}`}</b>
                  <div className="text-xs text-aw-muted truncate">
                    {ch.comicTitle} · {chapterUnitLabel(ch.unit, lang)} {ch.number} ·{' '}
                    {ch.pageCount > 0
                      ? `${ch.pageCount} ${t('pages')}`
                      : <span className="text-rose-300 font-bold">بدون صفحه / no pages</span>}
                    {' · '}{ch.published ? t('published') : t('draft')}
                  </div>
                </div>
                <button type="button" onClick={() => { setDelMsg(''); setDelError(false); setPendingDelete(ch); }}
                  className="shrink-0 min-h-11 px-4 rounded-full font-bold text-rose-200 border border-rose-400/40 hover:bg-rose-500/15 transition flex items-center gap-1.5"
                  aria-label={`حذف فصل ${ch.title || ch.number}`}>
                  <Trash2 size={16} />حذف فصل
                </button>
              </div>
            ))}
            {!managedChapters.length && !loadingChapters && <EmptyState title={t('noResults')} />}
          </div>
        </section>

        {/* Moderation */}
        <section className="mt-12">
          <h2 className="text-2xl font-black flex items-center gap-2"><Flag className="text-aw-pink" />{t('reports')}</h2>
          <div className="space-y-2.5 mt-4">
            {db.reports.map((r) => (
              <div key={r.id} className="glass rounded-2xl p-4 flex items-center gap-3">
                <div className="flex-1 min-w-0">
                  <b className="truncate block">{r.target}</b>
                  <span className="text-sm text-aw-muted">{r.reason} · {new Date(r.createdAt).toLocaleDateString()}</span>
                </div>
                <span className={`chip ${r.status === 'open' ? '!text-amber-300 !border-amber-400/40' : '!text-emerald-300 !border-emerald-400/40'}`}>
                  {r.status === 'open' ? t('open') : t('resolve')}
                </span>
                {r.status === 'open' && (
                  <button className="chip active" onClick={() => update((d) => ({
                    ...d, reports: d.reports.map((x) => x.id === r.id ? { ...x, status: 'resolved' as const } : x),
                  }))}>{t('resolve')}</button>
                )}
              </div>
            ))}
            {!db.reports.length && <EmptyState title={t('noResults')} />}
          </div>
        </section>
        {pendingDelete && createPortal(
          <div className="fixed inset-0 z-[9999] flex items-center justify-center overflow-y-auto overscroll-contain bg-black/75 px-4 py-6"
            onClick={() => { if (!deletingChapter) setPendingDelete(null); }}>
            <div role="dialog" aria-modal="true" aria-label="تأیید حذف فصل"
              className="glass relative my-auto max-h-[calc(100dvh-3rem)] w-full max-w-md overflow-y-auto overscroll-contain rounded-3xl border border-rose-400/30 p-5 sm:p-6"
              onClick={(e) => e.stopPropagation()}>
              <h3 className="text-xl font-black flex items-center gap-2 text-rose-200">
                <Trash2 size={20} />حذف فصل؟
              </h3>
              <p className="mt-3 font-bold break-words">
                {pendingDelete.title || `${chapterUnitLabel(pendingDelete.unit, lang)} ${pendingDelete.number}`}
                <span className="text-aw-muted font-semibold"> — {pendingDelete.comicTitle} · {chapterUnitLabel(pendingDelete.unit, lang)} {pendingDelete.number}</span>
              </p>
              <p className="mt-2 text-sm text-aw-muted leading-7">
                این فصل و همه‌ی صفحه‌هاش ({pendingDelete.pageCount} {t('pages')}) برای همیشه حذف می‌شن.
                این کار قابل برگشت نیست.
                <br />This chapter and all its pages will be permanently deleted. This cannot be undone.
              </p>
              {delError && delMsg && <p className="mt-3 font-bold text-rose-300 break-words">{delMsg}</p>}
              <div className="flex gap-2 mt-5">
                <button type="button" disabled={deletingChapter} onClick={() => void deleteChapter()}
                  className="min-h-11 px-6 rounded-full font-black text-white bg-rose-600 hover:bg-rose-500 transition disabled:opacity-40">
                  {deletingChapter ? 'در حال حذف…' : 'بله، حذف کن'}
                </button>
                <button type="button" disabled={deletingChapter} onClick={() => setPendingDelete(null)}
                  className="min-h-11 px-6 rounded-full font-bold glass disabled:opacity-40">
                  {t('cancel')}
                </button>
              </div>
            </div>
          </div>,
          document.body
        )}
      </div>
    </Gate>
  );
}

export function OwnerPage() {
  const { t, lang } = useI18n();
  const { db, user, update } = useStore();
  const [announcement, setAnnouncement] = useState(db.announcement);
  const [saved, setSaved] = useState(false);

  const totalViews = db.comics.reduce((s, c) => s + c.views, 0);
  const totalPages = db.chapters.reduce((s, c) => s + c.pages.length, 0);
  const topComics = [...db.comics].sort((a, b) => b.views - a.views).slice(0, 5);
  const maxViews = Math.max(1, ...topComics.map((c) => c.views));

  const moveSection = (i: number, delta: number) => {
    update((d) => {
      const sections = [...d.sections];
      const j = i + delta;
      if (j < 0 || j >= sections.length) return d;
      [sections[i], sections[j]] = [sections[j], sections[i]];
      return { ...d, sections };
    });
  };

  const setRole = (userId: string, role: Role) => {
    if (userId === user?.id) return; // owner cannot demote self here
    update((d) => ({ ...d, users: d.users.map((u) => u.id === userId ? { ...u, role } : u) }));
    if (supabase) void supabase.from('profiles').update({ role }).eq('id', userId);
  };

  return (
    <Gate ownerOnly>
      <div className="pt-8">
        <h1 className="page-title flex items-center gap-3">
          <Crown className="text-amber-300" size={32} />{t('owner')} <span className="grad-text">AW</span>
        </h1>

        <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-3 mt-7">
          {[
            [t('users'), db.users.length], [t('comics'), db.comics.length],
            [t('totalChapters'), db.chapters.length], [t('pages'), totalPages],
            [t('totalViews'), fmtNum(totalViews)], [t('reports'), db.reports.filter((r) => r.status === 'open').length],
          ].map(([label, value]) => (
            <div key={String(label)} className="glass rounded-3xl p-5 text-center">
              <div className="text-2xl md:text-3xl font-black grad-text">{value}</div>
              <div className="text-[11px] text-aw-muted font-bold mt-1">{label}</div>
            </div>
          ))}
        </div>

        <div className="grid lg:grid-cols-2 gap-6 mt-8">
          <section className="glass rounded-3xl p-6">
            <h2 className="font-black text-lg flex items-center gap-2"><BarChart3 className="text-aw-purple" />{t('trending')}</h2>
            <div className="space-y-3.5 mt-5">
              {topComics.map((c) => (
                <div key={c.id}>
                  <div className="flex justify-between text-sm font-semibold gap-3">
                    <span className="truncate">{lang === 'fa' ? c.titleFa : c.title}</span>
                    <span className="text-aw-muted flex items-center gap-1 shrink-0"><Eye size={13} />{fmtNum(c.views)}</span>
                  </div>
                  <div className="h-2.5 rounded-full bg-aw-surface mt-1.5 overflow-hidden">
                    <div className="h-full grad-btn rounded-full" style={{ width: `${(c.views / maxViews) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </section>

          <section className="glass rounded-3xl p-6">
            <h2 className="font-black text-lg flex items-center gap-2"><BookOpen className="text-aw-purple" />{t('homepageSections')}</h2>
            <div className="space-y-2 mt-4">
              {db.sections.map((s, i) => (
                <div key={s.key} className="flex items-center gap-2 bg-aw-surface/60 rounded-2xl px-3.5 py-2.5">
                  <span className="flex-1 font-semibold text-sm">{lang === 'fa' ? s.titleFa : s.titleEn}</span>
                  <button onClick={() => moveSection(i, -1)} className="grid place-items-center min-w-10 min-h-10 hover:text-aw-purple" aria-label={t('moveUp')}><ArrowUp size={15} /></button>
                  <button onClick={() => moveSection(i, 1)} className="grid place-items-center min-w-10 min-h-10 hover:text-aw-purple" aria-label={t('moveDown')}><ArrowDown size={15} /></button>
                  <button
                    onClick={() => update((d) => ({
                      ...d,
                      sections: d.sections.map((x) => x.key === s.key ? { ...x, enabled: !x.enabled } : x),
                    }))}
                    className={`chip ${s.enabled ? 'active' : ''}`}>
                    {s.enabled ? 'ON' : 'OFF'}
                  </button>
                </div>
              ))}
            </div>
          </section>
        </div>

        <section className="glass rounded-3xl p-6 mt-6">
          <h2 className="font-black text-lg flex items-center gap-2"><Users className="text-aw-purple" />{t('users')}</h2>
          <div className="space-y-2.5 mt-4">
            {db.users.map((u) => (
              <div key={u.id} className="flex flex-wrap items-center gap-3 bg-aw-surface/60 rounded-2xl px-4 py-3">
                <Avatar user={u} size={38} />
                <div className="flex-1 min-w-[140px] leading-tight">
                  <b>{u.displayName}</b>
                  <div className="text-xs text-aw-muted">@{u.username} · {u.email}</div>
                </div>
                <FancySelect className="w-auto min-w-[8rem]" value={u.role} disabled={u.id === user?.id} ariaLabel={t('role')}
                  onChange={(v) => setRole(u.id, v as Role)}
                  options={['user', 'moderator', 'admin', 'owner'].map((r) => ({ value: r, label: r }))} />
                {u.id !== user?.id && (
                  <button className={`chip ${u.suspended ? 'active' : '!text-rose-300 !border-rose-400/40'}`}
                    onClick={() => update((d) => ({
                      ...d, users: d.users.map((x) => x.id === u.id ? { ...x, suspended: !x.suspended } : x),
                    }))}>
                    {u.suspended ? t('restore') : t('suspend')}
                  </button>
                )}
              </div>
            ))}
          </div>
        </section>

        <section className="glass rounded-3xl p-6 mt-6 space-y-4">
          <h2 className="font-black text-lg">{t('platformSettings')}</h2>
          <label className="block">
            <span className="text-sm font-bold text-aw-muted">{t('announcement')}</span>
            <input value={announcement} onChange={(e) => setAnnouncement(e.target.value)} className="field mt-1" />
          </label>
          <div className="flex flex-wrap gap-6 text-sm font-semibold">
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={db.registrationOpen} className="accent-purple-500"
                onChange={(e) => update((d) => ({ ...d, registrationOpen: e.target.checked }))} />
              {t('registrationOpen')}
            </label>
            <label className="flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={db.maintenance} className="accent-pink-500"
                onChange={(e) => update((d) => ({ ...d, maintenance: e.target.checked }))} />
              {t('maintenanceMode')}
            </label>
          </div>
          <button className="grad-btn text-white font-black px-7 py-3 rounded-full shadow-glow"
            onClick={() => {
              update((d) => ({ ...d, announcement: announcement.trim() }));
              setSaved(true);
              setTimeout(() => setSaved(false), 2000);
            }}>
            {saved ? '✓ ' : ''}{t('save')}
          </button>
          <p className="text-xs text-aw-muted">
            <Link to="/admin" className="text-aw-purple font-bold">{t('admin')}</Link>
            {' · '}ANIME WORLD — ENTER YOUR NEXT WORLD
          </p>
        </section>
      </div>
    </Gate>
  );
}

export type ComicType = 'manhwa' | 'manga' | 'manhua';
export type ComicStatus = 'ongoing' | 'completed' | 'hiatus';
export type Role = 'owner' | 'admin' | 'moderator' | 'user';
export type LibraryStatus = 'reading' | 'completed' | 'planned' | 'paused' | 'favorite' | 'dropped';

export interface Comic {
  id: string;
  slug: string;
  title: string;
  titleFa: string;
  altTitles: string[];
  description: string;
  descriptionFa: string;
  type: ComicType;
  status: ComicStatus;
  author: string;
  artist: string;
  genres: string[];
  tags: string[];
  year: number;
  language: string;
  /** Hue used to generate the demo gradient cover when coverUrl is empty. */
  hue: number;
  coverUrl: string;
  bannerUrl: string;
  rating: number; // 0..5 aggregate
  ratingCount: number;
  views: number;
  featured: boolean;
  editorsPick: boolean;
  published: boolean;
  createdAt: string;
  updatedAt: string;
}

export type ChapterUnit = 'chapter' | 'season';

export const chapterUnitLabel = (unit: ChapterUnit | undefined, lang: 'fa' | 'en') =>
  lang === 'fa'
    ? (unit === 'chapter' ? 'چپتر' : 'فصل')
    : (unit === 'chapter' ? 'Chapter' : 'Season');

// The chapters table has no unit column; the unit (چپتر/فصل) is stored as the
// title prefix, e.g. "فصل 16" or "چپتر 77 — ...". Derive it from there.
export const chapterUnitFromTitle = (title: string | null | undefined): ChapterUnit =>
  (title || '').trim().startsWith('چپتر') ? 'chapter' : 'season';

export interface ChapterPage { id: string; url: string; }
export interface Chapter {
  id: string;
  comicId: string;
  unit?: ChapterUnit;
  number: number;
  title: string;
  pages: ChapterPage[];
  published: boolean;
  views: number;
  createdAt: string;
}

export interface User {
  id: string;
  username: string;
  displayName: string;
  email: string;
  /** Demo mode only: SHA-256 hash of the local password. Never set for Supabase users. */
  passwordHash?: string;
  avatarHue: number;
  avatarUrl?: string;
  bannerUrl?: string;
  isPublic?: boolean;
  bio: string;
  role: Role;
  favoriteGenres: string[];
  suspended: boolean;
  createdAt: string;
}

export interface LibraryEntry { userId: string; comicId: string; status: LibraryStatus; updatedAt: string; addedAt?: string; note?: string; manualChapter?: number; }
export interface Follow { userId: string; comicId: string; }
export interface Progress {
  userId: string; comicId: string; chapterId: string;
  page: number; percent: number; updatedAt: string;
}
export interface HistoryEntry { id: string; userId: string; comicId: string; chapterId: string; at: string; }
export interface Review {
  id: string; userId: string; comicId: string; rating: number; text: string; createdAt: string;
}
export interface Comment {
  id: string; userId: string; comicId: string | null; parentId: string | null;
  text: string; spoiler: boolean; likes: string[]; createdAt: string;
}
export interface AppNotification {
  id: string; userId: string; kind: 'chapter' | 'reply' | 'system' | 'announcement';
  title: string; body: string; link: string; read: boolean; createdAt: string;
}
export interface Report {
  id: string; userId: string; target: string; reason: string;
  status: 'open' | 'resolved'; createdAt: string;
}
export interface HomepageSection { key: string; titleEn: string; titleFa: string; enabled: boolean; }
export interface ReadingList {
  id: string; userId: string; name: string; description?: string; isPublic: boolean; comicIds: string[]; createdAt?: string;
}

export interface ReaderPrefs {
  mode: 'vertical' | 'page';
  direction: 'rtl' | 'ltr';
  fit: 'width' | 'height';
  background: 'dark' | 'black' | 'purple';
  pageSpacing: number;
  autoNext: boolean;
  showProgress: boolean;
}

export interface Db {
  comics: Comic[];
  chapters: Chapter[];
  users: User[];
  library: LibraryEntry[];
  follows: Follow[];
  progress: Progress[];
  history: HistoryEntry[];
  reviews: Review[];
  comments: Comment[];
  notifications: AppNotification[];
  reports: Report[];
  lists: ReadingList[];
  sections: HomepageSection[];
  announcement: string;
  maintenance: boolean;
  registrationOpen: boolean;
}

export const GENRES = [
  'Action', 'Adventure', 'Fantasy', 'Romance', 'Comedy', 'Drama', 'Mystery',
  'Horror', 'Thriller', 'Psychological', 'Sci-Fi', 'Supernatural',
  'Martial Arts', 'Historical', 'Slice of Life', 'Sports',
] as const;

export const GENRE_FA: Record<string, string> = {
  Action: 'اکشن', Adventure: 'ماجراجویی', Fantasy: 'فانتزی', Romance: 'عاشقانه',
  Comedy: 'کمدی', Drama: 'درام', Mystery: 'معمایی', Horror: 'ترسناک',
  Thriller: 'هیجانی', Psychological: 'روان‌شناختی', 'Sci-Fi': 'علمی‌تخیلی',
  Supernatural: 'ماورایی', 'Martial Arts': 'رزمی', Historical: 'تاریخی',
  'Slice of Life': 'زندگی روزمره', Sports: 'ورزشی',
};

export const uid = () =>
  (crypto.randomUUID ? crypto.randomUUID() : Math.random().toString(36).slice(2) + Date.now().toString(36));
export const slugify = (s: string) =>
  s.toLowerCase().trim().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '') || uid().slice(0, 8);
export const fmtNum = (n: number) =>
  n >= 1_000_000 ? (n / 1_000_000).toFixed(1) + 'M' : n >= 1000 ? (n / 1000).toFixed(1) + 'K' : String(n);

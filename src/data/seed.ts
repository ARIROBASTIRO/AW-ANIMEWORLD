import type { Chapter, Comic, Db } from '../lib/types';

// Demo catalog: 12 fully fictional series (no copyrighted titles or artwork).
// Covers are generated gradient/SVG art; chapter pages are generated SVG panels
// so the reader works completely offline. Replaced by real Supabase data when
// VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY are configured.

const now = Date.now();
const daysAgo = (d: number) => new Date(now - d * 86400000).toISOString();

type Seed = [string, string, Comic['type'], Comic['status'], string, string, string[], number, number, number, number, number, boolean, boolean, string, string];
// title, titleFa, type, status, author, artist, genres, year, hue, rating, views, chapters, featured, editorsPick, descEn, descFa
const SEEDS: Seed[] = [
  ['Blade of the Violet Rift', 'تیغ شکاف بنفش', 'manhwa', 'ongoing', 'Han Jiwoo', 'Studio Rift', ['Action', 'Fantasy', 'Martial Arts'], 2024, 272, 4.9, 2840000, 14, true, true,
    'A disgraced sword saint is reborn ten years before the Violet Rift devours his sect. This time, he will cut the sky itself.',
    'شمشیرزن رانده‌شده‌ای ده سال پیش از بلعیده‌شدن فرقه‌اش توسط شکاف بنفش دوباره متولد می‌شود؛ این بار خود آسمان را می‌بُرد.'],
  ['My Guild Master Is a Cat', 'رئیس صنفم یک گربه است', 'manhwa', 'ongoing', 'Park Sora', 'Momo Works', ['Comedy', 'Fantasy', 'Slice of Life'], 2025, 330, 4.7, 1230000, 9, true, false,
    'The strongest guild in the kingdom is secretly run by a talking cat who pays in fish and blackmail.',
    'قوی‌ترین صنف پادشاهی مخفیانه توسط گربه‌ای سخنگو اداره می‌شود که با ماهی و باج‌گیری حقوق می‌دهد.'],
  ['Neon Ronin 2099', 'رونین نئونی ۲۰۹۹', 'manga', 'ongoing', 'Kaito Mori', 'Kaito Mori', ['Action', 'Sci-Fi', 'Thriller'], 2023, 195, 4.8, 1980000, 18, true, true,
    'In a rain-drowned Neo-Kyoto, a masterless cyber-swordsman takes one last contract: protect the girl who can rewrite the city.',
    'در نئوکیوتوی غرق در باران، شمشیرزن سایبری بی‌ارباب آخرین قراردادش را می‌گیرد: محافظت از دختری که می‌تواند شهر را بازنویسی کند.'],
  ['The Alchemist of Paper Moons', 'کیمیاگر ماه‌های کاغذی', 'manga', 'completed', 'Yuna Hoshizaki', 'Ren Aoki', ['Fantasy', 'Drama', 'Romance'], 2021, 45, 4.9, 860000, 22, false, true,
    'She folds moons from paper and sells them to people who have lost their nights. One customer asks for a moon that never sets.',
    'او از کاغذ ماه تا می‌کند و به کسانی می‌فروشد که شب‌هایشان را گم کرده‌اند. یک مشتری ماهی می‌خواهد که هرگز غروب نکند.'],
  ['Emperor of the Jade Storm', 'امپراتور طوفان یشم', 'manhua', 'ongoing', 'Li Wei', 'Azure Ink', ['Martial Arts', 'Historical', 'Action'], 2024, 150, 4.6, 1540000, 16, true, false,
    'Betrayed by his own court, the young emperor returns disguised as a storm-wandering physician to reclaim the Jade Throne.',
    'امپراتور جوان که درباریانش به او خیانت کردند، در لباس پزشک دوره‌گرد بازمی‌گردد تا تخت یشم را پس بگیرد.'],
  ['Starfall Academy', 'آکادمی سقوط ستاره', 'manhwa', 'ongoing', 'Choi Minseo', 'Nova Pen', ['Fantasy', 'Adventure', 'Romance'], 2025, 255, 4.5, 970000, 8, false, false,
    'Every hundred years a star falls into the academy lake and grants one wish. This year, two students reach it at the same time.',
    'هر صد سال ستاره‌ای در دریاچه‌ی آکادمی می‌افتد و یک آرزو برآورده می‌کند. امسال دو دانش‌آموز هم‌زمان به آن می‌رسند.'],
  ['Ghost Frequency', 'فرکانس ارواح', 'manga', 'hiatus', 'Sana Kurogane', 'Ito Works', ['Horror', 'Mystery', 'Psychological'], 2022, 210, 4.7, 640000, 11, false, true,
    'A late-night radio host realizes her callers are describing crimes that have not happened yet — in her own voice.',
    'مجری رادیوی نیمه‌شب می‌فهمد تماس‌گیرنده‌ها جنایت‌هایی را شرح می‌دهند که هنوز رخ نداده‌اند؛ با صدای خودش.'],
  ['Cultivation of the Ninth Petal', 'پرورش نهمین گلبرگ', 'manhua', 'ongoing', 'Chen Yu', 'Petal Studio', ['Fantasy', 'Romance', 'Supernatural'], 2023, 315, 4.4, 1120000, 20, false, false,
    'A flower seller with a cursed bloodline cultivates nine petals of power, each one costing her a memory of the man she loves.',
    'گل‌فروشی با تبار نفرین‌شده نه گلبرگ قدرت پرورش می‌دهد و هر گلبرگ خاطره‌ای از مرد محبوبش را از او می‌گیرد.'],
  ['Dungeon Delivery Service', 'سرویس تحویل سیاه‌چال', 'manhwa', 'completed', 'Oh Taeyang', 'Box & Blade', ['Comedy', 'Adventure', 'Fantasy'], 2022, 25, 4.8, 1410000, 15, false, false,
    'Heroes need potions mid-boss-fight. Someone has to deliver them. That someone is very tired and very fast.',
    'قهرمان‌ها وسط نبرد با باس به معجون نیاز دارند. کسی باید آن‌ها را برساند؛ کسی بسیار خسته و بسیار سریع.'],
  ['The Last Lighthouse Keeper', 'آخرین نگهبان فانوس دریایی', 'manga', 'completed', 'Mio Tanabe', 'Mio Tanabe', ['Drama', 'Slice of Life', 'Supernatural'], 2020, 185, 4.9, 520000, 10, false, true,
    'The sea took the town, the ships, and eventually the light itself. He still climbs the tower every night.',
    'دریا شهر و کشتی‌ها و سرانجام خود نور را گرفت. او هنوز هر شب از برج بالا می‌رود.'],
  ['Heavenly Demon Returns to School', 'شیطان آسمانی به مدرسه برمی‌گردد', 'manhua', 'ongoing', 'Zhang Hao', 'Demon Ink', ['Action', 'Comedy', 'Martial Arts'], 2025, 0, 4.3, 880000, 7, false, false,
    'The Heavenly Demon conquered the martial world, got bored, and enrolled in high school to finally learn algebra.',
    'شیطان آسمانی دنیای رزمی را فتح کرد، حوصله‌اش سر رفت و در دبیرستان ثبت‌نام کرد تا بالاخره جبر یاد بگیرد.'],
  ['Chronicles of the Glass Dragon', 'وقایع اژدهای شیشه‌ای', 'manhwa', 'ongoing', 'Seo Yeon', 'Prism Art', ['Adventure', 'Fantasy', 'Drama'], 2024, 175, 4.6, 760000, 12, true, false,
    'A dragon made of living glass carries the last map of a drowned continent on its wings — and every empire wants it.',
    'اژدهایی از شیشه‌ی زنده آخرین نقشه‌ی قاره‌ای غرق‌شده را روی بال‌هایش حمل می‌کند و همه‌ی امپراتوری‌ها آن را می‌خواهند.'],
];

export function seedDb(): Db {
  const comics: Comic[] = [];
  const chapters: Chapter[] = [];
  SEEDS.forEach((s, i) => {
    const [title, titleFa, type, status, author, artist, genres, year, hue, rating, views, nCh, featured, editorsPick, desc, descFa] = s;
    const id = `demo-comic-${i + 1}`;
    const slug = title.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
    comics.push({
      id, slug, title, titleFa, altTitles: [], description: desc, descriptionFa: descFa,
      type, status, author, artist, genres, tags: genres.slice(0, 2), year,
      language: type === 'manhwa' ? 'Korean' : type === 'manga' ? 'Japanese' : 'Chinese',
      hue, coverUrl: '', bannerUrl: '', rating, ratingCount: 400 + i * 137, views,
      featured, editorsPick, published: true,
      createdAt: daysAgo(120 - i * 7), updatedAt: daysAgo(i % 6),
    });
    for (let c = 1; c <= nCh; c++) {
      const pages = Array.from({ length: 8 }, (_, p) => ({
        id: `${id}-ch${c}-p${p + 1}`,
        url: `awpage://${hue}/${c}/${p + 1}/8`,
      }));
      chapters.push({
        id: `${id}-ch${c}`, comicId: id, number: c,
        title: c === 1 ? 'Prologue' : `Chapter ${c}`,
        pages, published: true, views: Math.round(views / nCh),
        createdAt: daysAgo(Math.max(0, (nCh - c) * 6 + (i % 5))),
      });
    }
  });

  return {
    comics, chapters,
    users: [
      { id: 'demo-owner', username: 'owner', displayName: 'AW Owner', email: 'owner@animeworld.local', avatarHue: 272, bio: 'Founder of Anime World.', role: 'owner', favoriteGenres: ['Fantasy', 'Action'], suspended: false, createdAt: daysAgo(200) },
      { id: 'demo-admin', username: 'admin', displayName: 'AW Admin', email: 'admin@animeworld.local', avatarHue: 195, bio: 'Content team.', role: 'admin', favoriteGenres: ['Sci-Fi'], suspended: false, createdAt: daysAgo(180) },
      { id: 'demo-reader', username: 'reader', displayName: 'Demo Reader', email: 'reader@animeworld.local', avatarHue: 330, bio: 'Just here for the stories.', role: 'user', favoriteGenres: ['Romance', 'Comedy'], suspended: false, createdAt: daysAgo(60) },
    ],
    library: [], follows: [], progress: [], history: [], reviews: [],
    comments: [
      { id: 'demo-comment-1', userId: 'demo-reader', comicId: 'demo-comic-1', parentId: null, text: 'Chapter 1 hooked me instantly. That final panel!', spoiler: false, likes: [], createdAt: daysAgo(2) },
      { id: 'demo-comment-2', userId: 'demo-admin', comicId: null, parentId: null, text: 'Welcome to Anime World! Tell us what you are reading this week.', spoiler: false, likes: [], createdAt: daysAgo(3) },
    ],
    notifications: [], reports: [], lists: [],
    sections: [
      { key: 'continue', titleEn: 'Continue Reading', titleFa: 'ادامه‌ی خواندن', enabled: true },
      { key: 'trending', titleEn: 'Trending This Week', titleFa: 'داغ‌های این هفته', enabled: true },
      { key: 'popular', titleEn: 'Most Popular', titleFa: 'محبوب‌ترین‌ها', enabled: true },
      { key: 'latest', titleEn: 'Recently Updated', titleFa: 'تازه به‌روزشده‌ها', enabled: true },
      { key: 'new', titleEn: 'New Arrivals', titleFa: 'تازه‌واردها', enabled: true },
      { key: 'editors', titleEn: "Editor's Picks", titleFa: 'انتخاب سردبیر', enabled: true },
      { key: 'completed', titleEn: 'Completed Series', titleFa: 'سری‌های کامل‌شده', enabled: true },
      { key: 'gems', titleEn: 'Hidden Gems', titleFa: 'گوهرهای پنهان', enabled: true },
    ],
    announcement: '',
    maintenance: false,
    registrationOpen: true,
  };
}

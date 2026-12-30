import { Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './components/layout';
import { EmptyState } from './components/ui';
import { useI18n } from './lib/i18n';
import Home from './pages/Home';
import Explore, { GenresPage } from './pages/Explore';
import ComicDetail from './pages/ComicDetail';
import Reader from './pages/Reader';
import {
  AuthPage, CommunityPage, HistoryPage, LibraryPage, StatisticsPage,
  NotificationsPage, ProfilePage, SettingsPage,
} from './pages/user';
import { AdminPage, OwnerPage } from './pages/admin';
import { Link } from 'react-router-dom';

function NotFound() {
  const { t } = useI18n();
  return (
    <div className="pt-16 text-center">
      <EmptyState title={t('notFound')} />
      <Link to="/" className="inline-block mt-6 grad-btn text-white font-black px-8 py-3 rounded-full shadow-glow">
        {t('goHome')}
      </Link>
    </div>
  );
}

export default function App() {
  return (
    <Routes>
      <Route path="/read/:comicSlug/:chapterId" element={<Reader />} />
      <Route element={<Layout />}>
        <Route index element={<Home />} />
        <Route path="/explore" element={<Explore />} />
        <Route path="/manhwa" element={<Explore fixedType="manhwa" />} />
        <Route path="/manga" element={<Explore fixedType="manga" />} />
        <Route path="/manhua" element={<Navigate to="/explore" replace />} />
        <Route path="/latest" element={<Explore preset="latest" />} />
        <Route path="/trending" element={<Explore preset="trending" />} />
        <Route path="/genres" element={<GenresPage />} />
        <Route path="/comic/:slug" element={<ComicDetail />} />
        <Route path="/library" element={<LibraryPage />} />
        <Route path="/statistics" element={<StatisticsPage />} />
        <Route path="/history" element={<HistoryPage />} />
        <Route path="/notifications" element={<NotificationsPage />} />
        <Route path="/profile/:username" element={<ProfilePage />} />
        <Route path="/settings" element={<SettingsPage />} />
        <Route path="/community" element={<CommunityPage />} />
        <Route path="/auth" element={<AuthPage />} />
        <Route path="/admin" element={<AdminPage />} />
        <Route path="/owner" element={<OwnerPage />} />
        <Route path="*" element={<NotFound />} />
      </Route>
    </Routes>
  );
}

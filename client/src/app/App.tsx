import { lazy, Suspense, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/authStore';
import { LandingPage } from '@/features/auth/LandingPage';
import { HomePage } from '@/features/rooms/HomePage';
import { Layout } from './Layout';

const LobbyPage = lazy(() =>
  import('@/features/rooms/LobbyPage').then((m) => ({ default: m.LobbyPage }))
);
const MatchPage = lazy(() =>
  import('@/features/match/MatchPage').then((m) => ({ default: m.MatchPage }))
);
const SoloHomePage = lazy(() =>
  import('@/features/solo/SoloHomePage').then((m) => ({ default: m.SoloHomePage }))
);
const SoloPage = lazy(() =>
  import('@/features/solo/SoloPage').then((m) => ({ default: m.SoloPage }))
);
const WeeklyPage = lazy(() =>
  import('@/features/weekly/WeeklyPage').then((m) => ({ default: m.WeeklyPage }))
);
const WeeklyChallengePage = lazy(() =>
  import('@/features/weekly/WeeklyChallengePage').then((m) => ({
    default: m.WeeklyChallengePage,
  }))
);
const LeaderboardPage = lazy(() =>
  import('@/features/leaderboard/LeaderboardPage').then((m) => ({
    default: m.LeaderboardPage,
  }))
);
const ProfilePage = lazy(() =>
  import('@/features/profile/ProfilePage').then((m) => ({ default: m.ProfilePage }))
);

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 30_000,
      refetchOnWindowFocus: false,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { loading, profile } = useAuthStore();
  if (loading) {
    return <main className="p-8 text-muted">Authenticating...</main>;
  }
  if (!profile) {
    return <Navigate to="/" replace />;
  }
  return <>{children}</>;
}

export function App() {
  const init = useAuthStore((s) => s.init);

  useEffect(() => {
    return init();
  }, [init]);

  return (
    <QueryClientProvider client={queryClient}>
      <BrowserRouter>
        <Suspense fallback={<main className="p-8 text-muted">Loading arena...</main>}>
          <Routes>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<Navigate to="/" replace />} />
            <Route
              element={
                <ProtectedRoute>
                  <Layout />
                </ProtectedRoute>
              }
            >
              <Route path="/arena" element={<HomePage />} />
              <Route path="/room/:code" element={<LobbyPage />} />
              <Route path="/match/:id" element={<MatchPage />} />
              <Route path="/solo" element={<SoloHomePage />} />
              <Route path="/solo/:id" element={<SoloPage />} />
              <Route path="/weekly" element={<WeeklyPage />} />
              <Route path="/weekly/:slug" element={<WeeklyChallengePage />} />
              <Route path="/leaderboard" element={<LeaderboardPage />} />
              <Route path="/u/:username" element={<ProfilePage />} />
            </Route>
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </Suspense>
      </BrowserRouter>
    </QueryClientProvider>
  );
}

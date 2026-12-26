import { useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuthStore } from '@/features/auth/authStore';
import { LandingPage } from '@/features/auth/LandingPage';
import { HomePage } from '@/features/rooms/HomePage';
import { LobbyPage } from '@/features/rooms/LobbyPage';
import { MatchPage } from '@/features/match/MatchPage';
import { SoloHomePage } from '@/features/solo/SoloHomePage';
import { SoloPage } from '@/features/solo/SoloPage';
import { WeeklyPage } from '@/features/weekly/WeeklyPage';
import { WeeklyChallengePage } from '@/features/weekly/WeeklyChallengePage';
import { LeaderboardPage } from '@/features/leaderboard/LeaderboardPage';
import { ProfilePage } from '@/features/profile/ProfilePage';
import { Layout } from './Layout';

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      retry: 1,
      staleTime: 10_000,
    },
  },
});

function ProtectedRoute({ children }: { children: React.ReactNode }) {
  const { loading, profile } = useAuthStore();
  if (loading) {
    return <div className="p-8 text-muted">Authenticating...</div>;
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
      </BrowserRouter>
    </QueryClientProvider>
  );
}

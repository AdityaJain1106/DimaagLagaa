import { Link, Outlet, useLocation } from 'react-router-dom';
import { useAuthStore } from '@/features/auth/authStore';

export function Layout() {
  const { profile, logout } = useAuthStore();
  const location = useLocation();
  const inMatch = location.pathname.startsWith('/match/');

  if (inMatch) {
    return <Outlet />;
  }

  return (
    <div className="min-h-screen flex flex-col">
      <header className="sticky top-0 z-30 border-b border-line bg-surface">
        <div className="max-w-[1100px] mx-auto px-4 py-3 flex items-center justify-between gap-4 flex-wrap">
          <Link
            to="/arena"
            className="text-[20px] sm:text-[24px] text-ink tracking-wider no-underline"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            DIMAAGLAGAA
          </Link>

          {profile && (
            <nav className="flex items-center gap-4 text-[14px] flex-wrap">
              <Link
                to="/solo"
                className={`no-underline hover:text-info ${
                  location.pathname.startsWith('/solo') ? 'text-info font-bold' : 'text-ink'
                }`}
              >
                Solo Play
              </Link>
              <Link
                to="/weekly"
                className={`no-underline hover:text-info ${
                  location.pathname.startsWith('/weekly') ? 'text-info font-bold' : 'text-ink'
                }`}
              >
                Weekly Boss
              </Link>
              <Link
                to="/arena"
                className={`no-underline hover:text-info ${
                  location.pathname === '/arena' || location.pathname.startsWith('/room')
                    ? 'text-info font-bold'
                    : 'text-ink'
                }`}
              >
                Arena
              </Link>
              <Link
                to="/leaderboard"
                className={`no-underline hover:text-info ${
                  location.pathname === '/leaderboard' ? 'text-info font-bold' : 'text-ink'
                }`}
              >
                Leaderboard
              </Link>
              <Link
                to={`/u/${profile.username}`}
                className={`no-underline hover:text-info ${
                  location.pathname.startsWith('/u/') ? 'text-info font-bold' : 'text-ink'
                }`}
              >
                Profile ({profile.totalXp} XP)
              </Link>
              <button type="button" className="btn py-1.5 px-3 text-[14px]" onClick={() => void logout()}>
                Sign out
              </button>
            </nav>
          )}
        </div>
      </header>

      <main className="flex-1">
        <Outlet />
      </main>
    </div>
  );
}

import { Link, Outlet, useLocation } from 'react-router-dom';
import { Flame, Swords, Trophy, User, Zap } from 'lucide-react';
import { useAuthStore } from '@/features/auth/authStore';

export function Layout() {
  const { profile, logout } = useAuthStore();
  const location = useLocation();
  const inMatch = location.pathname.startsWith('/match/');
  const hideMobileBottomBar =
    !profile || /^\/(solo|weekly)\/.+/.test(location.pathname);

  if (inMatch) {
    return <Outlet />;
  }

  const mobileTabs = profile
    ? [
        {
          to: '/arena',
          label: 'Arena',
          icon: Swords,
          active: location.pathname === '/arena' || location.pathname.startsWith('/room'),
        },
        {
          to: '/solo',
          label: 'Solo',
          icon: Zap,
          active: location.pathname.startsWith('/solo'),
        },
        {
          to: '/weekly',
          label: 'Boss',
          icon: Flame,
          active: location.pathname.startsWith('/weekly'),
        },
        {
          to: '/leaderboard',
          label: 'Ranks',
          icon: Trophy,
          active: location.pathname === '/leaderboard',
        },
        {
          to: `/u/${profile.username}`,
          label: 'Profile',
          icon: User,
          active: location.pathname.startsWith('/u/'),
        },
      ]
    : [];

  return (
    <div className="min-h-screen flex flex-col overflow-x-hidden max-w-full">
      <header className="sticky top-0 z-30 w-full border-b border-line bg-surface">
        {/* Mobile Slim Top Header (< md) */}
        <div className="md:hidden w-full h-14 px-4 flex items-center justify-between gap-3">
          <Link
            to="/arena"
            className="text-[18px] text-ink tracking-wider no-underline truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            DIMAAGLAGAA
          </Link>
          {profile && (
            <Link
              to={`/u/${profile.username}`}
              className="text-[14px] font-bold text-action tabular-nums px-2.5 py-1 border border-line rounded-[2px] bg-raised no-underline shrink-0"
            >
              {profile.totalXp} XP
            </Link>
          )}
        </div>

        {/* Desktop Navbar (>= md) — unchanged */}
        <div className="hidden md:flex max-w-[1100px] mx-auto px-4 py-3 items-center justify-between gap-4 flex-wrap">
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

      <main className={`flex-1 ${hideMobileBottomBar ? '' : 'pb-20 md:pb-0'}`}>
        <Outlet />
      </main>

      {/* Mobile Fixed Bottom Tab Bar (< md) */}
      {!hideMobileBottomBar && (
        <nav
          aria-label="Mobile navigation"
          className="md:hidden fixed bottom-0 inset-x-0 w-full z-40 bg-surface border-t border-line pb-[env(safe-area-inset-bottom)]"
        >
          <div className="grid grid-cols-5 h-16">
            {mobileTabs.map((tab) => {
              const Icon = tab.icon;
              return (
                <Link
                  key={tab.to}
                  to={tab.to}
                  className={`min-h-[48px] flex flex-col items-center justify-center gap-1 text-[11px] font-bold no-underline border-t-2 transition-colors ${
                    tab.active
                      ? 'border-info text-info bg-raised'
                      : 'border-transparent text-muted hover:text-ink'
                  }`}
                >
                  <Icon size={18} strokeWidth={2.2} aria-hidden="true" />
                  <span>{tab.label}</span>
                </Link>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}

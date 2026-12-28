import { useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';

interface WeeklyChallengeSummary {
  id: string;
  weekKey: string;
  slug: string;
  problemNumber: number;
  title: string;
  topic: string;
  difficulty: 'EASY' | 'MEDIUM' | 'HARD';
  xpReward: number;
  solved: boolean;
}

interface WeeklyLeaderboardRow {
  rank: number;
  id: string;
  username: string;
  avatar: string | null;
  solvedCount: number;
  totalSolveMs: number;
}

interface WeeklyHubResponse {
  weekKey: string;
  challenges: WeeklyChallengeSummary[];
  leaderboard: WeeklyLeaderboardRow[];
}

function formatSolveTime(ms: number): string {
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return mins > 0 ? `${mins}m ${secs}s` : `${(ms / 1000).toFixed(1)}s`;
}

export function WeeklyPage() {
  usePageTitle('Weekly Boss');
  const navigate = useNavigate();
  const { profile, fixtureMode } = useAuthStore();

  const { data, isLoading } = useQuery({
    queryKey: ['weekly-challenges'],
    queryFn: () => api.get<WeeklyHubResponse>('/weekly'),
    enabled: Boolean(profile && isBackendConfigured && !fixtureMode),
  });

  if (isLoading) {
    return (
      <div className="max-w-[960px] mx-auto px-4 py-12 text-muted">
        Loading Weekly Boss challenges...
      </div>
    );
  }

  const challenges = data?.challenges ?? [];
  const leaderboard = data?.leaderboard ?? [];

  return (
    <div className="max-w-[960px] mx-auto px-4 pt-10 pb-16 flex flex-col gap-10">
      <PixelBackdrop />
      <div>
        <h1
          className="text-[28px] sm:text-[36px] text-action leading-none"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          WEEKLY BOSS
        </h1>
        <p className="text-[14px] text-muted mt-2">
          {data?.weekKey ?? 'This Week'} · Pick a DSA Boss to solve from scratch. Fastest solvers rank highest.
        </p>
      </div>

      {/* First-glance challenge cards: Name + Topic Tag only */}
      {challenges.length === 0 ? (
        <div className="card card-pixel p-6 text-muted">
          No Weekly Boss challenges seeded yet. Run `npm run seed` after applying migrations.
        </div>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          {challenges.map((c) => (
            <button
              key={c.slug}
              type="button"
              onClick={() => navigate(`/weekly/${c.slug}`)}
              className="card card-pixel p-6 text-left flex flex-col gap-4 hover:-translate-y-0.5 hover:border-info hover:bg-raised transition-transform duration-150 cursor-pointer"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-[12px] font-bold px-2 py-0.5 border border-info text-info rounded-[2px]">
                  {c.topic}
                </span>
                <span className="text-[13px] font-bold text-action">
                  {c.solved ? (
                    <span className="text-correct">✓ Solved</span>
                  ) : (
                    `+${c.xpReward} XP`
                  )}
                </span>
              </div>

              <div className="text-[20px] font-bold text-ink">
                {c.problemNumber}. {c.title}
              </div>

              <div className="text-[13px] text-muted mt-auto">
                Click to open editor →
              </div>
            </button>
          ))}
        </div>
      )}

      {/* Weekly Boss Speed Leaderboard */}
      <section className="flex flex-col gap-3">
        <h2 className="text-[20px] font-bold text-ink">Weekly Boss Leaderboard</h2>
        <div className="card card-pixel-lg overflow-x-auto">
          {leaderboard.length === 0 ? (
            <div className="p-6 flex items-center justify-between gap-4 flex-wrap text-[14px] text-muted">
              <div className="flex items-center gap-3">
                <span className="px-2 py-0.5 border border-action text-action font-bold rounded-[2px] text-[12px]">
                  #1
                </span>
                <span>No solves yet this week. Be the first to claim #1!</span>
              </div>
              <span className="text-[12px] uppercase tracking-wider text-muted">Unclaimed</span>
            </div>
          ) : (
            <table className="w-full text-left text-[14px]">
              <thead className="border-b border-line/60 text-muted">
                <tr>
                  <th className="p-3">Rank</th>
                  <th className="p-3">Contestant</th>
                  <th className="p-3">Solved</th>
                  <th className="p-3 text-right">Total Solve Time</th>
                </tr>
              </thead>
              <tbody>
                {leaderboard.map((row) => (
                  <tr
                    key={row.id}
                    className={`border-b border-line/30 last:border-0 ${
                      row.id === profile?.id ? 'bg-raised text-info font-bold' : ''
                    }`}
                  >
                    <td className="p-3 tabular-nums">#{row.rank}</td>
                    <td className="p-3 flex items-center gap-2">
                      <PixelAvatar seed={row.id} size={24} />
                      <span>{row.username}</span>
                    </td>
                    <td className="p-3 tabular-nums text-correct">{row.solvedCount} / {challenges.length || 2}</td>
                    <td className="p-3 text-right tabular-nums text-action">
                      {formatSolveTime(row.totalSolveMs)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </section>
    </div>
  );
}

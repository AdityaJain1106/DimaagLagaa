import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import type { LeaderboardPeriod, LeaderboardResponse } from '@shared/contracts';
import { FIXTURE_USERS } from '@shared/fixtures';
import { PixelAvatar } from '@/components/PixelAvatar';
import { PixelBackdrop } from '@/components/PixelBackdrop';
import { useAuthStore } from '@/features/auth/authStore';
import { api, isBackendConfigured } from '@/lib/api';
import { usePageTitle } from '@/hooks/usePageTitle';

const FIXTURE_LEADERBOARD: LeaderboardResponse = {
  period: 'all',
  rows: FIXTURE_USERS.map((u, idx) => ({
    id: u.id,
    username: u.username,
    avatar: u.avatar,
    rank: idx + 1,
    xp: u.totalXp,
    tier: u.tier,
    wins: 5 - idx,
  })),
  callerRow: null,
};

export function LeaderboardPage() {
  usePageTitle('Leaderboard');
  const { profile, fixtureMode } = useAuthStore();
  const [period, setPeriod] = useState<LeaderboardPeriod>('all');

  const { data, isLoading } = useQuery({
    queryKey: ['leaderboard', period],
    queryFn: () => {
      if (fixtureMode || !isBackendConfigured) {
        return Promise.resolve({ ...FIXTURE_LEADERBOARD, period });
      }
      return api.get<LeaderboardResponse>(`/leaderboard?period=${period}`);
    },
  });

  const tabs: Array<{ id: LeaderboardPeriod; label: string }> = [
    { id: 'all', label: 'All-time' },
    { id: 'week', label: 'Weekly' },
    { id: 'month', label: 'Monthly' },
  ];

  return (
    <div className="max-w-[900px] mx-auto px-4 py-10 flex flex-col gap-6">
      <PixelBackdrop />
      <div className="flex items-center justify-between flex-wrap gap-4">
        <h1
          className="text-[28px] sm:text-[32px] text-info leading-none"
          style={{ fontFamily: 'var(--font-display)' }}
        >
          LEADERBOARD
        </h1>
        <div className="flex gap-2">
          {tabs.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`btn py-2 px-4 text-[14px] ${
                period === t.id
                  ? 'border-info text-info bg-raised'
                  : 'border-line text-muted hover:text-ink'
              }`}
              onClick={() => setPeriod(t.id)}
            >
              {t.label}
            </button>
          ))}
        </div>
      </div>

      <div className="card card-pixel-lg overflow-x-auto">
        {isLoading ? (
          <div className="p-6 text-muted">Loading leaderboard...</div>
        ) : (
          <table className="w-full text-left text-[14px]">
            <thead className="border-b border-line/60 text-muted">
              <tr>
                <th className="p-3">#</th>
                <th className="p-3">Player</th>
                <th className="p-3">Tier</th>
                <th className="p-3">Wins</th>
                <th className="p-3 text-right">XP</th>
              </tr>
            </thead>
            <tbody>
              {(data?.rows ?? []).map((row) => (
                <tr
                  key={row.id}
                  className={`border-b border-line/30 last:border-0 ${
                    row.id === profile?.id ? 'bg-raised text-info font-bold' : ''
                  }`}
                >
                  <td className="p-3 tabular-nums">{row.rank}</td>
                  <td className="p-3 flex items-center gap-2">
                    <PixelAvatar seed={row.id} size={24} />
                    <span>{row.username}</span>
                  </td>
                  <td className="p-3">{row.tier}</td>
                  <td className="p-3 tabular-nums">{row.wins}</td>
                  <td className="p-3 text-right tabular-nums text-action">{row.xp}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}

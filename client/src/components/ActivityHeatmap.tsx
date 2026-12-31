import { useEffect, useMemo, useRef, useState } from 'react';
import type { ActivityDay, ActivityHeatmap as ActivityHeatmapData } from '@shared/contracts';

const PALETTE = ['#160b29', '#1f4f59', '#2f8d94', '#4deeea', '#ffbe0b'] as const;

function getCellColor(count: number): string {
  if (count <= 0) return PALETTE[0];
  if (count === 1) return PALETTE[1];
  if (count <= 3) return PALETTE[2];
  if (count <= 5) return PALETTE[3];
  return PALETTE[4];
}

function formatDayLabel(isoDay: string): string {
  const [y, m, d] = isoDay.split('-').map(Number);
  const dt = new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1));
  return dt.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function formatBreakdown(day: ActivityDay): string {
  if (day.count === 0) return `${formatDayLabel(day.day)} · 0 activities`;
  const parts: string[] = [];
  if (day.breakdown.arena > 0) parts.push(`${day.breakdown.arena} Arena`);
  if (day.breakdown.championship > 0) parts.push(`${day.breakdown.championship} Champ`);
  if (day.breakdown.solo > 0) parts.push(`${day.breakdown.solo} Solo`);
  if (day.breakdown.boss > 0) parts.push(`${day.breakdown.boss} Boss`);
  return `${formatDayLabel(day.day)} · ${day.count} total · ${parts.join(', ')}`;
}

interface ActivityHeatmapProps {
  data?: ActivityHeatmapData | null;
  isLoading?: boolean;
}

export function ActivityHeatmap({ data, isLoading = false }: ActivityHeatmapProps) {
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const [activeDay, setActiveDay] = useState<ActivityDay | null>(null);

  const days = data?.days ?? [];
  const leadingEmptyCount = useMemo(() => {
    if (days.length === 0) return 0;
    const [y, m, d] = days[0]!.day.split('-').map(Number);
    return new Date(Date.UTC(y!, (m ?? 1) - 1, d ?? 1)).getUTCDay();
  }, [days]);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el || days.length === 0) return;
    el.scrollLeft = el.scrollWidth;
  }, [days.length]);

  const displayDay = activeDay ?? (days.length > 0 ? days[days.length - 1]! : null);

  return (
    <div className="flex flex-col gap-5">
      {/* Activity Log Card */}
      <section className="card card-pixel bg-surface border border-line p-4 sm:p-5 flex flex-col gap-5">
        {/* Top 3-Column Streak Stat Strip */}
        <div className="grid grid-cols-3 gap-2 sm:gap-3">
          <div className="p-3 bg-raised/50 border border-line/60 rounded-[2px] flex flex-col gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-muted uppercase tracking-wider">
              Current Streak
            </span>
            <span
              className="text-[20px] sm:text-[24px] text-action leading-none tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {data?.currentStreak ?? 0}d
            </span>
          </div>
          <div className="p-3 bg-raised/50 border border-line/60 rounded-[2px] flex flex-col gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-muted uppercase tracking-wider">
              Longest Streak
            </span>
            <span
              className="text-[20px] sm:text-[24px] text-info leading-none tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {data?.longestStreak ?? 0}d
            </span>
          </div>
          <div className="p-3 bg-raised/50 border border-line/60 rounded-[2px] flex flex-col gap-1">
            <span className="text-[10px] sm:text-[11px] font-bold text-muted uppercase tracking-wider">
              Active Days
            </span>
            <span
              className="text-[20px] sm:text-[24px] text-ink leading-none tabular-nums"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {data?.activeDays ?? 0}
            </span>
          </div>
        </div>

        {/* 26-Week Pixel Grid */}
        {isLoading ? (
          <div className="py-6 text-[13px] text-muted">Loading activity grid...</div>
        ) : (
          <div ref={scrollRef} className="w-full overflow-x-auto pb-1">
            <div
              className="grid grid-flow-col grid-rows-7 gap-1 w-max"
              role="grid"
              aria-label="26-week coding activity heatmap"
            >
              {Array.from({ length: leadingEmptyCount }).map((_, idx) => (
                <div
                  key={`pad-${idx}`}
                  className="w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-none"
                  aria-hidden="true"
                />
              ))}
              {days.map((day) => {
                const isSelected = activeDay?.day === day.day;
                return (
                  <button
                    key={day.day}
                    type="button"
                    onMouseEnter={() => setActiveDay(day)}
                    onFocus={() => setActiveDay(day)}
                    onClick={() => setActiveDay(day)}
                    aria-label={formatBreakdown(day)}
                    className={`w-3 h-3 sm:w-3.5 sm:h-3.5 rounded-none border-0 p-0 cursor-pointer ${
                      isSelected ? 'outline outline-1 outline-ink' : ''
                    }`}
                    style={{ backgroundColor: getCellColor(day.count) }}
                  />
                );
              })}
            </div>
          </div>
        )}
      </section>

      {/* Bottom Info Bar Card */}
      <div className="card card-pixel bg-surface border border-line p-4 flex items-center justify-between gap-3 flex-wrap text-[12px]">
        <div className="text-ink font-bold min-h-[18px]">
          {displayDay ? formatBreakdown(displayDay) : 'No activity recorded'}
        </div>
        <div className="flex items-center gap-1.5 text-muted shrink-0">
          <span>Less</span>
          {PALETTE.map((hex) => (
            <span
              key={hex}
              className="w-3 h-3 rounded-none inline-block border border-line/30"
              style={{ backgroundColor: hex }}
              aria-hidden="true"
            />
          ))}
          <span>More</span>
        </div>
      </div>
    </div>
  );
}

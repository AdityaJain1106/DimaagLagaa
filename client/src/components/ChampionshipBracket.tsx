import type { ChampionshipBracketEntry } from '@shared/contracts';
import { PixelAvatar } from './PixelAvatar';

interface ChampionshipBracketProps {
  bracket: ChampionshipBracketEntry[];
  currentRound: number;
  totalRounds: number;
  myId?: string;
}

export function ChampionshipBracket({
  bracket,
  currentRound,
  totalRounds,
  myId,
}: ChampionshipBracketProps) {
  const startedWithEight = totalRounds === 3;
  const champion = bracket.find((p) => p.status === 'CHAMPION') ?? null;

  const qfPlayers = startedWithEight ? bracket : [];
  const sfPlayers = startedWithEight
    ? bracket.filter((p) => p.eliminatedRound === null || p.eliminatedRound >= 2)
    : bracket;
  const finalRoundNum = startedWithEight ? 3 : 2;
  const finalPlayers = bracket.filter(
    (p) => p.eliminatedRound === null || p.eliminatedRound >= finalRoundNum
  );

  const renderColumn = (
    title: string,
    players: ChampionshipBracketEntry[],
    roundIdx: number,
    activeNow: boolean
  ) => (
    <div className="card card-pixel p-4 flex flex-col gap-3 min-w-[210px] flex-1">
      <div className="flex items-center justify-between gap-2 border-b border-line/40 pb-2">
        <span className="text-[13px] font-bold text-info uppercase tracking-wider">{title}</span>
        {activeNow && (
          <span className="text-[11px] font-bold px-1.5 py-0.5 border border-action text-action rounded-[2px]">
            LIVE
          </span>
        )}
      </div>

      <div className="flex flex-col gap-2">
        {players.length === 0 ? (
          <div className="p-3 border border-dashed border-line/40 rounded-[2px] text-[12px] text-muted text-center">
            TBD
          </div>
        ) : (
          players.map((p) => {
            const isMe = p.id === myId;
            const eliminatedHere = p.status === 'ELIMINATED' && p.eliminatedRound === roundIdx;
            const qualifiedHere =
              p.status === 'CHAMPION' ||
              (p.qualifiedRound !== null && p.qualifiedRound >= roundIdx);

            return (
              <div
                key={p.id}
                className={`px-3 py-2 rounded-[2px] border flex items-center justify-between gap-2 text-[13px] ${
                  isMe
                    ? 'border-info bg-raised'
                    : eliminatedHere
                      ? 'border-line/40 bg-surface opacity-60'
                      : 'border-line bg-surface'
                }`}
              >
                <div className="flex items-center gap-2 min-w-0">
                  <PixelAvatar seed={p.id} size={22} />
                  <span
                    className={`truncate font-bold ${
                      p.status === 'CHAMPION'
                        ? 'text-action'
                        : isMe
                          ? 'text-info'
                          : 'text-ink'
                    }`}
                  >
                    {p.username}
                  </span>
                </div>
                {p.status === 'CHAMPION' ? (
                  <span className="text-[11px] font-bold text-action shrink-0">CHAMP</span>
                ) : eliminatedHere ? (
                  <span className="text-[11px] font-bold text-wrong shrink-0">OUT</span>
                ) : qualifiedHere ? (
                  <span className="text-[11px] font-bold text-correct shrink-0">ADV</span>
                ) : (
                  <span className="text-[11px] text-muted shrink-0">LIVE</span>
                )}
              </div>
            );
          })
        )}
      </div>
    </div>
  );

  return (
    <div className="w-full overflow-x-auto pb-2">
      <div className="flex flex-col lg:flex-row items-stretch gap-4 min-w-0">
        {startedWithEight &&
          renderColumn('QF · 8 → 4', qfPlayers, 1, currentRound === 1 && !champion)}
        {renderColumn(
          'SF · 4 → 2',
          sfPlayers,
          startedWithEight ? 2 : 1,
          currentRound === (startedWithEight ? 2 : 1) && !champion
        )}
        {renderColumn(
          'FINAL · 2 → 1',
          finalPlayers,
          finalRoundNum,
          currentRound === finalRoundNum && !champion
        )}

        {/* Champion Column */}
        <div className="card card-pixel p-4 flex flex-col justify-center items-center gap-3 min-w-[200px] border-action">
          <span className="text-[13px] font-bold text-action uppercase tracking-wider">
            CHAMPION
          </span>
          {champion ? (
            <div className="flex flex-col items-center gap-2 text-center">
              <PixelAvatar seed={champion.id} size={48} />
              <div
                className="text-[18px] font-bold text-action"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {champion.username}
              </div>
              <span className="text-[12px] font-bold text-correct">+100 XP</span>
            </div>
          ) : (
            <div className="p-4 border border-dashed border-action/40 rounded-[2px] text-[12px] text-muted text-center w-full">
              Awaiting Winner
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

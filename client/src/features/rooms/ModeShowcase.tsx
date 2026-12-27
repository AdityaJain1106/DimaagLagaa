import { type GameMode } from '@shared/contracts';

const CODE_ROUNDS_ENABLED = import.meta.env.VITE_CODE_ROUNDS_ENABLED !== 'false';

interface ModeCardMeta {
  mode: GameMode;
  title: string;
  roundsLabel: string;
  subtitle: string;
  breakdownBadge: string;
  description: string;
  requiresCode: boolean;
}

const MODE_CARDS: ModeCardMeta[] = [
  {
    mode: 'MIX',
    title: 'MIX',
    roundsLabel: '7 Rounds',
    subtitle: 'The Full Arena Experience',
    breakdownBadge: '2 MCQ · 3 Debug · 2 Partial',
    description: 'Best for balanced players; tests speed, bug hunting, and problem solving.',
    requiresCode: true,
  },
  {
    mode: 'MCQ_ONLY',
    title: 'MCQ ONLY',
    roundsLabel: '10 Rounds',
    subtitle: 'Rapid Fire Sprint',
    breakdownBadge: '10 MCQs · 45s each',
    description: 'Pure concepts and output prediction at high speed.',
    requiresCode: false,
  },
  {
    mode: 'CODE_ONLY',
    title: 'CODE ONLY',
    roundsLabel: '5 Rounds',
    subtitle: 'Pure Implementation',
    breakdownBadge: '3 Debug · 2 Partial',
    description: 'Hands-on coding rounds with live judge evaluation.',
    requiresCode: true,
  },
];

interface ModeShowcaseProps {
  value: GameMode;
  onChange: (mode: GameMode) => void;
  disabled?: boolean;
}

export function ModeShowcase({ value, onChange, disabled = false }: ModeShowcaseProps) {
  return (
    <div className="grid grid-cols-1 md:grid-cols-3 gap-4" role="radiogroup" aria-label="Game mode">
      {MODE_CARDS.map((item) => {
        const modeDisabled = disabled || (item.requiresCode && !CODE_ROUNDS_ENABLED);
        const selected = value === item.mode;

        return (
          <button
            key={item.mode}
            type="button"
            role="radio"
            aria-checked={selected}
            disabled={modeDisabled}
            onClick={() => onChange(item.mode)}
            className={`card p-5 text-left flex flex-col justify-between gap-4 transition-transform duration-100 ${
              modeDisabled
                ? 'opacity-50 cursor-not-allowed border-line/50'
                : selected
                  ? 'border-info bg-raised cursor-pointer shadow-[0_0_0_1px_var(--color-info)]'
                  : 'border-line bg-surface hover:bg-raised/70 cursor-pointer active:translate-y-[2px]'
            }`}
          >
            <div className="flex flex-col gap-3">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <span
                      className={`text-[18px] font-bold tracking-wide ${
                        selected ? 'text-info' : 'text-ink'
                      }`}
                    >
                      {item.title}
                    </span>
                    <span className="text-[12px] font-bold px-2 py-0.5 rounded-[2px] border border-line text-muted bg-surface">
                      {item.roundsLabel}
                    </span>
                  </div>
                  <p className="text-[13px] font-bold text-action mt-1">{item.subtitle}</p>
                </div>

                {item.requiresCode && !CODE_ROUNDS_ENABLED ? (
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-[2px] border border-wrong text-wrong bg-surface shrink-0">
                    Disabled
                  </span>
                ) : selected ? (
                  <span className="text-[11px] font-bold uppercase px-2 py-0.5 rounded-[2px] bg-info text-surface shrink-0">
                    Selected
                  </span>
                ) : null}
              </div>

              <div className="inline-flex w-fit items-center px-2.5 py-1 rounded-[2px] border border-line/80 bg-surface text-[12px] font-bold text-ink">
                {item.breakdownBadge}
              </div>
            </div>

            <p className="text-[13px] text-muted leading-[1.55]">{item.description}</p>
          </button>
        );
      })}
    </div>
  );
}

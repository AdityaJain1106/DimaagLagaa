import { GAME_MODE_CONFIG, type GameMode } from '@shared/contracts';

const CODE_ROUNDS_ENABLED = import.meta.env.VITE_CODE_ROUNDS_ENABLED !== 'false';
const MODES: GameMode[] = CODE_ROUNDS_ENABLED
  ? ['MIX', 'MCQ_ONLY', 'CODE_ONLY']
  : ['MCQ_ONLY'];

interface ModeSelectorProps {
  value: GameMode;
  onChange: (mode: GameMode) => void;
  disabled?: boolean;
}

export function ModeSelector({ value, onChange, disabled = false }: ModeSelectorProps) {
  return (
    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
      {MODES.map((m) => {
        const cfg = GAME_MODE_CONFIG[m];
        const selected = value === m;
        return (
          <button
            key={m}
            type="button"
            disabled={disabled}
            onClick={() => onChange(m)}
            className={`p-3 text-left border rounded-[2px] flex flex-col gap-1 transition-colors cursor-pointer ${
              selected
                ? 'border-info bg-raised text-ink'
                : 'border-line bg-surface text-ink hover:bg-raised/60'
            }`}
          >
            <span className={`text-[14px] font-bold ${selected ? 'text-info' : 'text-ink'}`}>
              {cfg.label}
            </span>
            <span className="text-[12px] text-muted leading-[1.4]">{cfg.description}</span>
          </button>
        );
      })}
    </div>
  );
}

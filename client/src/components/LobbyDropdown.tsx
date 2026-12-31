import { useEffect, useRef } from 'react';

export interface DropdownOption<T extends string> {
  value: T;
  title: string;
  subtitle: string;
}

interface LobbyDropdownProps<T extends string> {
  label: string;
  value: T;
  options: Array<DropdownOption<T>>;
  isOpen: boolean;
  onToggle: () => void;
  onClose: () => void;
  onSelect: (val: T) => void;
  disabled?: boolean;
  locked?: boolean;
  displayTitle?: boolean;
  direction?: 'down' | 'up';
}

export function LobbyDropdown<T extends string>({
  label,
  value,
  options,
  isOpen,
  onToggle,
  onClose,
  onSelect,
  disabled = false,
  locked = false,
  displayTitle = false,
  direction = 'down',
}: LobbyDropdownProps<T>) {
  const containerRef = useRef<HTMLDivElement | null>(null);
  const selected = options.find((o) => o.value === value) ?? options[0]!;
  const effectiveOpen = isOpen && !locked && !disabled;

  useEffect(() => {
    if (!effectiveOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        onClose();
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    window.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      window.removeEventListener('keydown', handleKeyDown);
    };
  }, [effectiveOpen, onClose]);

  return (
    <div ref={containerRef} className="relative flex flex-col gap-1.5">
      <div className="flex items-center justify-between gap-2">
        <span className="text-[12px] font-bold text-muted uppercase tracking-wider">{label}</span>
        {locked && (
          <span className="text-[11px] font-bold text-muted uppercase">Host only</span>
        )}
      </div>
      <button
        type="button"
        disabled={disabled || locked}
        aria-haspopup="listbox"
        aria-expanded={effectiveOpen}
        onClick={onToggle}
        className={`w-full p-3 text-left border rounded-[2px] flex items-center justify-between gap-3 transition-colors ${
          locked
            ? 'border-line/60 bg-surface/80 cursor-default'
            : effectiveOpen
              ? 'border-info bg-raised cursor-pointer'
              : 'border-line bg-surface hover:border-info cursor-pointer'
        } disabled:opacity-80`}
      >
        <div className="min-w-0 flex flex-col gap-0.5">
          <span
            className={`truncate leading-tight ${
              displayTitle
                ? 'text-[16px] text-info tracking-wide'
                : 'text-[14px] font-bold text-info'
            }`}
            style={displayTitle ? { fontFamily: 'var(--font-display)' } : undefined}
          >
            {selected.title}
          </span>
          <span className="text-[12px] text-muted truncate">{selected.subtitle}</span>
        </div>
        {!locked && (
          <span className="text-[14px] text-info shrink-0" aria-hidden="true">
            {effectiveOpen ? '▴' : '▾'}
          </span>
        )}
      </button>

      {effectiveOpen && (
        <div
          role="listbox"
          aria-label={label}
          className={`absolute left-0 right-0 z-30 bg-surface border border-info card-pixel rounded-[2px] py-1 ${
            direction === 'up' ? 'bottom-full mb-1' : 'top-full mt-1'
          }`}
        >
          {options.map((opt) => {
            const active = opt.value === value;
            return (
              <button
                key={opt.value}
                type="button"
                role="option"
                aria-selected={active}
                onClick={() => {
                  onSelect(opt.value);
                  onClose();
                }}
                className={`w-full px-3 py-2.5 text-left flex flex-col gap-0.5 cursor-pointer transition-colors ${
                  active ? 'bg-raised text-info' : 'text-ink hover:bg-raised/60'
                }`}
              >
                <span
                  className={`text-[14px] font-bold leading-tight ${
                    active ? 'text-info' : 'text-ink'
                  }`}
                  style={displayTitle ? { fontFamily: 'var(--font-display)' } : undefined}
                >
                  {opt.title}
                </span>
                <span className="text-[12px] text-muted">{opt.subtitle}</span>
              </button>
            );
          })}
        </div>
      )}
    </div>
  );
}

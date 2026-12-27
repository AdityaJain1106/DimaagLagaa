import { useEffect } from 'react';

const DEFAULT_TITLE = 'DimaagLagaa — Coding Battle Arena';

export function usePageTitle(title?: string | null): void {
  useEffect(() => {
    const trimmed = title?.trim();
    document.title = trimmed ? `${trimmed} | DimaagLagaa` : DEFAULT_TITLE;
    return () => {
      document.title = DEFAULT_TITLE;
    };
  }, [title]);
}

'use client';

import type { ReactNode } from 'react';
import { useTranslation } from '@/shared/i18n';

export function LoadingStatus({ children }: { children: ReactNode }) {
  const { dict } = useTranslation();

  return (
    <div role="status" aria-busy>
      <span className="sr-only">{dict.common.loading}</span>
      {children}
    </div>
  );
}

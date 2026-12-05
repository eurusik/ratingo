'use client';

import type { ReactNode } from 'react';
import { useTranslation } from '@/shared/i18n';

export function LoadingStatus({
  children,
  className,
}: {
  children: ReactNode;
  className?: string;
}) {
  const { dict } = useTranslation();

  return (
    <div role="status" aria-busy className={className}>
      <span className="sr-only">{dict.common.loading}</span>
      {children}
    </div>
  );
}

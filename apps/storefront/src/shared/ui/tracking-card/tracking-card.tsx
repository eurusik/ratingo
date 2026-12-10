'use client';

import { useId, type ReactNode } from 'react';
import { TRACKING_CARD } from './tracking-card-layout';

export function TrackingCard({ children }: { children: (headingId: string) => ReactNode }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={TRACKING_CARD}>
      {children(headingId)}
    </section>
  );
}

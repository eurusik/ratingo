'use client';

import { useId, type ReactNode } from 'react';

export const TRACKING_CARD = 'flex flex-col gap-3 rounded-3xl bg-surface/45 p-4 backdrop-blur-xl';

export function TrackingCard({ children }: { children: (headingId: string) => ReactNode }) {
  const headingId = useId();

  return (
    <section aria-labelledby={headingId} className={TRACKING_CARD}>
      {children(headingId)}
    </section>
  );
}

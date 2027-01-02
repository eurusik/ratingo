import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { StatsPage, statsMetadata } from '@/pages/my-stats';
import { AfterNavigationTransition } from '@/shared/ui';

export const prefetch = 'partial';

export async function generateMetadata(): Promise<Metadata> {
  return statsMetadata(await getRequestLocale());
}

export default function StatsRoute() {
  return (
    <AfterNavigationTransition>
      <StatsPage />
    </AfterNavigationTransition>
  );
}

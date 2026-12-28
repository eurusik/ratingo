import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { StatsPage, statsMetadata } from '@/pages/my-stats';

export async function generateMetadata(): Promise<Metadata> {
  return statsMetadata(await getRequestLocale());
}

export default function StatsRoute() {
  return <StatsPage />;
}

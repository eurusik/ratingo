import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { ChangesPage, changesMetadata } from '@/pages/moderation';

export async function generateMetadata(): Promise<Metadata> {
  return changesMetadata(await getRequestLocale());
}

export default function ChangesRoute() {
  return <ChangesPage />;
}

import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { TeamPage, teamMetadata } from '@/pages/moderation';
import { AfterNavigationTransition } from '@/shared/ui';

export async function generateMetadata(): Promise<Metadata> {
  return teamMetadata(await getRequestLocale());
}

export default function TeamRoute() {
  return (
    <AfterNavigationTransition>
      <TeamPage />
    </AfterNavigationTransition>
  );
}

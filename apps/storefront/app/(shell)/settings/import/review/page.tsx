import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { ImportReviewPage, settingsMetadata } from '@/pages/settings';
import { AfterNavigationTransition } from '@/shared/ui';

export async function generateMetadata(): Promise<Metadata> {
  return settingsMetadata(await getRequestLocale(), 'import');
}

export default function ImportReviewRoute() {
  return (
    <AfterNavigationTransition>
      <ImportReviewPage />
    </AfterNavigationTransition>
  );
}

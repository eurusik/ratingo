import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { TitleChangesPage, titleChangesMetadata } from '@/pages/moderation';
import { AfterNavigationTransition } from '@/shared/ui';

export async function generateMetadata(): Promise<Metadata> {
  return titleChangesMetadata(await getRequestLocale());
}

export default async function TitleChangesRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AfterNavigationTransition>
      <TitleChangesPage mediaItemId={id} />
    </AfterNavigationTransition>
  );
}

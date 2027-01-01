import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { ChangePage, changeMetadata } from '@/pages/moderation';
import { AfterNavigationTransition } from '@/shared/ui';

export async function generateMetadata(): Promise<Metadata> {
  return changeMetadata(await getRequestLocale());
}

export default async function ChangeRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return (
    <AfterNavigationTransition>
      <ChangePage revisionId={id} />
    </AfterNavigationTransition>
  );
}

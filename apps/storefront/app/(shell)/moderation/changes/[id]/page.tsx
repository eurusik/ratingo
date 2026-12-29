import type { Metadata } from 'next';
import { getRequestLocale } from '@/app/entrypoint';
import { ChangePage, changeMetadata } from '@/pages/moderation';

export async function generateMetadata(): Promise<Metadata> {
  return changeMetadata(await getRequestLocale());
}

export default async function ChangeRoute({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return <ChangePage revisionId={id} />;
}

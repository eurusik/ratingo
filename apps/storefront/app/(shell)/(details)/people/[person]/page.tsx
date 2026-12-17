import type { Metadata } from 'next';
import { getRequestVisitorKind } from '@/app/entrypoint';
import { PersonPage, personPageMetadata } from '@/pages/person';

interface PersonRouteProps {
  params: Promise<{ person: string }>;
}

export async function generateMetadata({ params }: PersonRouteProps): Promise<Metadata> {
  const { person } = await params;
  return personPageMetadata(person, await getRequestVisitorKind());
}

export default async function PersonRoute({ params }: PersonRouteProps) {
  const { person } = await params;
  const visitor = await getRequestVisitorKind();
  return <PersonPage param={person} visitor={visitor} />;
}

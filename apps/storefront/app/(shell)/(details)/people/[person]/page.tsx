import type { Metadata } from 'next';
import { getRequestVisitor } from '@/app/entrypoint';
import { PersonPage, personPageMetadata } from '@/pages/person';

interface PersonRouteProps {
  params: Promise<{ person: string }>;
}

export async function generateMetadata({ params }: PersonRouteProps): Promise<Metadata> {
  const { person } = await params;
  return personPageMetadata(person, await getRequestVisitor());
}

export default async function PersonRoute({ params }: PersonRouteProps) {
  const { person } = await params;
  const visitor = await getRequestVisitor();
  return <PersonPage param={person} visitor={visitor} />;
}

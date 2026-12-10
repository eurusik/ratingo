import type { Metadata } from 'next';
import { PersonPage, personPageMetadata } from '@/pages/person';

interface PersonRouteProps {
  params: Promise<{ person: string }>;
}

export async function generateMetadata({ params }: PersonRouteProps): Promise<Metadata> {
  const { person } = await params;
  return personPageMetadata(person);
}

export default async function PersonRoute({ params }: PersonRouteProps) {
  const { person } = await params;
  return <PersonPage param={person} />;
}

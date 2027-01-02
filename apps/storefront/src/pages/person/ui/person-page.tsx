import { connection } from 'next/server';
import type { Visitor } from '@ratingo/web-core/visitor';
import { JsonLd } from '@/shared/lib';
import { resolvePerson } from '../api/resolve-person';
import { serviceToday } from '../model/person-dates';
import { personJsonLd } from '../model/person-seo';
import { PersonView } from './person-view';

interface PersonPageProps {
  param: string;
  visitor: Visitor;
}

export async function PersonPage({ param, visitor }: PersonPageProps) {
  const person = await resolvePerson(param, visitor);
  await connection();
  const renderedAt = new Date();

  return (
    <>
      <JsonLd data={personJsonLd(person)} />
      <PersonView
        key={person.tmdbId}
        initialPerson={person}
        today={serviceToday(renderedAt)}
        loadedAt={renderedAt.getTime()}
      />
    </>
  );
}

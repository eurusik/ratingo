import type { Visitor } from '@ratingo/web-core/visitor';
import { JsonLd } from '@/shared/lib';
import { Reveal } from '@/shared/ui';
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
  const renderedAt = new Date();

  return (
    <>
      <JsonLd data={personJsonLd(person)} />
      <Reveal className="flex flex-col">
        <PersonView
          key={person.tmdbId}
          initialPerson={person}
          today={serviceToday(renderedAt)}
          loadedAt={renderedAt.getTime()}
        />
      </Reveal>
    </>
  );
}

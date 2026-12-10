import { JsonLd } from '@/shared/lib';
import { resolvePerson } from '../api/resolve-person';
import { serviceToday } from '../model/person-dates';
import { personJsonLd } from '../model/person-seo';
import { PersonView } from './person-view';

export async function PersonPage({ param }: { param: string }) {
  const person = await resolvePerson(param);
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

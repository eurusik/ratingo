import { JsonLd } from '@/shared/lib';
import { resolvePerson } from '../api/resolve-person';
import { serviceToday } from '../model/person-dates';
import { personJsonLd } from '../model/person-seo';
import { PersonView } from './person-view';

export async function PersonPage({ param }: { param: string }) {
  const person = await resolvePerson(param);

  return (
    <>
      <JsonLd data={personJsonLd(person)} />
      <PersonView initialPerson={person} today={serviceToday(new Date())} />
    </>
  );
}

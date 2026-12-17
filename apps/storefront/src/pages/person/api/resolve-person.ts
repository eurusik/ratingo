import { notFound, permanentRedirect } from 'next/navigation';
import type { VisitorKind } from '@ratingo/web-core/visitor';
import { loadPerson, type PersonPage } from '@/shared/api';
import { parsePersonParam, personRoute } from '@/shared/config';

export async function resolvePerson(param: string, visitor: VisitorKind): Promise<PersonPage> {
  const parsed = parsePersonParam(param);
  if (!parsed) notFound();
  const person = await loadPerson(parsed.tmdbId, visitor);
  if (!person) notFound();
  if (parsed.slug !== person.slug) permanentRedirect(personRoute(person.tmdbId, person.slug));
  return person;
}

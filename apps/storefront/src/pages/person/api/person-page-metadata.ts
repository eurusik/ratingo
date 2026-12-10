import type { Metadata } from 'next';
import { personMetadata } from '../model/person-seo';
import { resolvePerson } from './resolve-person';

export async function personPageMetadata(param: string): Promise<Metadata> {
  return personMetadata(await resolvePerson(param));
}

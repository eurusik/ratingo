import type { Metadata } from 'next';
import type { VisitorKind } from '@ratingo/web-core/visitor';
import { personMetadata } from '../model/person-seo';
import { resolvePerson } from './resolve-person';

export async function personPageMetadata(param: string, visitor: VisitorKind): Promise<Metadata> {
  return personMetadata(await resolvePerson(param, visitor));
}

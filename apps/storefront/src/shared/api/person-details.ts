import { cache } from 'react';
import type { Visitor, VisitorKind } from '@ratingo/web-core/visitor';
import type { CatalogCache } from './request-cache';
import { orNullWhenNotFound } from './not-found';
import { peopleApi, type PersonPage } from './people';

const UNCACHED_PER_VISITOR: CatalogCache = { revalidateSeconds: 0 };

const loadPersonOncePerRequest = cache(
  (tmdbId: number, kind: VisitorKind, clientIp: string | null): Promise<PersonPage | null> =>
    orNullWhenNotFound(() =>
      peopleApi.getPerson(tmdbId, { cache: UNCACHED_PER_VISITOR, visitor: { kind, clientIp } }),
    ),
);

export const loadPerson = (
  tmdbId: number,
  { kind, clientIp }: Visitor,
): Promise<PersonPage | null> => loadPersonOncePerRequest(tmdbId, kind, clientIp);

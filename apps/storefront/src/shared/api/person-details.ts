import { cache } from 'react';
import type { VisitorKind } from '@ratingo/web-core/visitor';
import { servesStoredPageOnly } from '../visitor';
import type { CatalogCache } from './request-cache';
import { orNullWhenNotFound } from './not-found';
import { peopleApi, type PersonPage } from './people';

const PERSON_CACHE: CatalogCache = { revalidateSeconds: 300 };

const UNCACHED_FOR_STORED_PAGE_VISITORS: CatalogCache = { revalidateSeconds: 0 };

const personCacheFor = (visitor: VisitorKind): CatalogCache =>
  servesStoredPageOnly(visitor) ? UNCACHED_FOR_STORED_PAGE_VISITORS : PERSON_CACHE;

export const loadPerson = cache(
  (tmdbId: number, visitor: VisitorKind): Promise<PersonPage | null> =>
    orNullWhenNotFound(() =>
      peopleApi.getPerson(tmdbId, { cache: personCacheFor(visitor), visitor }),
    ),
);

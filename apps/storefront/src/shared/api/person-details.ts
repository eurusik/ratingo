import { cache } from 'react';
import type { CatalogCache } from './request-cache';
import { orNullWhenNotFound } from './not-found';
import { peopleApi, type PersonPage } from './people';

const PERSON_CACHE: CatalogCache = { revalidateSeconds: 300 };

export const loadPerson = cache((tmdbId: number): Promise<PersonPage | null> =>
  orNullWhenNotFound(() => peopleApi.getPerson(tmdbId, PERSON_CACHE)),
);

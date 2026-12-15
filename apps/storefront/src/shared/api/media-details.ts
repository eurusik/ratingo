import { cache } from 'react';
import {
  catalogApi,
  type CatalogCache,
  type MediaType,
  type MovieCast,
  type MovieDetails,
  type ShowCast,
  type ShowDetails,
  type TitleCrew,
  type TitleResolution,
} from './catalog';
import { orNullWhenNotFound } from './not-found';

const DETAILS_CACHE: CatalogCache = { revalidateSeconds: 600 };

export const loadMovieBySlug = cache((slug: string): Promise<MovieDetails | null> =>
  orNullWhenNotFound(() => catalogApi.getMovieBySlug(slug, DETAILS_CACHE)),
);

export const loadShowBySlug = cache((slug: string): Promise<ShowDetails | null> =>
  orNullWhenNotFound(() => catalogApi.getShowBySlug(slug, DETAILS_CACHE)),
);

const RESOLUTION_CACHE: CatalogCache = { revalidateSeconds: 60 };

export const resolveTitleSlug = cache(
  (type: MediaType, slug: string): Promise<TitleResolution | null> =>
    orNullWhenNotFound(() => catalogApi.resolveTitle(type, slug, RESOLUTION_CACHE)),
);

const CREDITS_CACHE: CatalogCache = { revalidateSeconds: 600 };

export const loadMovieCast = cache((slug: string): Promise<MovieCast | null> =>
  orNullWhenNotFound(() => catalogApi.getMovieCast(slug, CREDITS_CACHE)),
);

export const loadShowCast = cache((slug: string): Promise<ShowCast | null> =>
  orNullWhenNotFound(() => catalogApi.getShowCast(slug, CREDITS_CACHE)),
);

export const loadCrew = cache((type: MediaType, slug: string): Promise<TitleCrew | null> =>
  orNullWhenNotFound(() => catalogApi.getCrew(type, slug, CREDITS_CACHE)),
);

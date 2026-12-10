import { notFound } from 'next/navigation';
import {
  loadCrew,
  loadMovieBySlug,
  loadMovieCast,
  loadShowBySlug,
  loadShowCast,
  type MediaType,
  type MovieDetails,
  type ShowDetails,
} from '@/shared/api';
import type { TitleCredits } from '../model/credit-groups';
import type { CreditsView } from '../model/credits-view';

export interface CreditsSubject {
  mediaItemId: string;
  title: string;
  slug: string;
  castCount: number;
  crewCount: number;
  credits: TitleCredits;
}

export async function loadCreditsTitle(
  type: MediaType,
  slug: string,
): Promise<MovieDetails | ShowDetails> {
  const details = type === 'movie' ? await loadMovieBySlug(slug) : await loadShowBySlug(slug);
  if (!details) notFound();
  return details;
}

async function loadTitleCredits(
  type: MediaType,
  slug: string,
  view: CreditsView,
): Promise<TitleCredits | null> {
  if (view === 'crew') {
    const data = await loadCrew(type, slug);
    return data && { kind: 'crew', data };
  }
  if (type === 'movie') {
    const data = await loadMovieCast(slug);
    return data && { kind: 'movieCast', data };
  }
  const data = await loadShowCast(slug);
  return data && { kind: 'showCast', data };
}

export async function loadCreditsSubject(
  type: MediaType,
  slug: string,
  view: CreditsView,
): Promise<CreditsSubject> {
  const [details, credits] = await Promise.all([
    loadCreditsTitle(type, slug),
    loadTitleCredits(type, slug, view),
  ]);
  if (!credits) notFound();
  return {
    mediaItemId: details.id,
    title: details.title,
    slug: details.slug,
    castCount: credits.data.castCount,
    crewCount: credits.data.crewCount,
    credits,
  };
}

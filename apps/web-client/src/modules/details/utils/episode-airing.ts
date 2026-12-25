import type { components } from '@ratingo/api-contract';

type AiringEpisode = Pick<components['schemas']['EpisodeDto'], 'airDate' | 'airedFrom'>;

export function episodeAiredFromMs({ airedFrom, airDate }: AiringEpisode): number | null {
  const airedFromDate = airedFrom ?? airDate;
  return airedFromDate ? Date.parse(airedFromDate) : null;
}

export function isUpcomingEpisode(episode: AiringEpisode, now: number): boolean {
  const airedFromMs = episodeAiredFromMs(episode);
  return airedFromMs !== null && airedFromMs > now;
}

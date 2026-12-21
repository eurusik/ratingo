import { type EpisodeKey } from './models/episode-alignment.model';

export function episodeKey({ seasonNumber, number }: EpisodeKey): string {
  return `${seasonNumber}:${number}`;
}

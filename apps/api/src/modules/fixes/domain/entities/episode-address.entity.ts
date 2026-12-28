export interface EpisodeAddress {
  seasonNumber: number;
  episodeNumber: number;
}

export function toEpisodeAddress({ seasonNumber, episodeNumber }: EpisodeAddress): EpisodeAddress {
  return { seasonNumber, episodeNumber };
}

export function toAddressKey({ seasonNumber, episodeNumber }: EpisodeAddress): string {
  return `${seasonNumber}:${episodeNumber}`;
}

export function isSameAddress(a: EpisodeAddress, b: EpisodeAddress): boolean {
  return a.seasonNumber === b.seasonNumber && a.episodeNumber === b.episodeNumber;
}

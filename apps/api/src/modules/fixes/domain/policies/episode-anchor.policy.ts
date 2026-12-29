import { pickSourceEpisodeTitle } from '@/modules/shared/episode-text';

import { AnchorVerdict, type AnchorVerdictType } from '../constants/override.constants';
import {
  isSameAddress,
  toAddressKey,
  type EpisodeAddress,
} from '../entities/episode-address.entity';
import type {
  EpisodeAnchor,
  EpisodeListing,
  SourceEpisode,
  SourceSeasons,
} from '../entities/episode-anchor.entity';

import { cleanSingleLine } from './fix-text.policy';

export interface AnchorCheck {
  verdict: AnchorVerdictType;
  foundAt: SourceEpisode | null;
}

export function listEpisodesAfterWrite(
  storedEpisodes: readonly SourceEpisode[],
  written: SourceSeasons,
): SourceEpisode[] {
  const replacedSeasons = new Set([...written.completeSeasons, ...written.removedSeasons]);
  const stored = new Map(storedEpisodes.map((episode) => [toAddressKey(episode), episode]));
  const writtenAddresses = new Set(written.episodes.map(toAddressKey));
  const untouched = storedEpisodes.filter(
    (episode) =>
      !replacedSeasons.has(episode.seasonNumber) && !writtenAddresses.has(toAddressKey(episode)),
  );
  const sent = written.episodes.map((episode) => ({
    ...episode,
    airDay: episode.airDay && (stored.get(toAddressKey(episode))?.airDay ?? episode.airDay),
  }));
  return [...untouched, ...sent];
}

export function captureAnchor(
  address: EpisodeAddress,
  episodes: readonly SourceEpisode[],
): EpisodeAnchor {
  const episode = episodes.find((candidate) => isSameAddress(candidate, address));
  const originalTitle = pickSourceEpisodeTitle(episode?.originalTitle);
  return {
    originalTitle,
    titleIsUnique: findByTitle(originalTitle, episodes).length === 1,
    airDay: episode?.airDay ?? null,
    seasonSize: countSeason(address.seasonNumber, episodes),
  };
}

export function refreshAnchor(
  anchor: EpisodeAnchor,
  address: EpisodeAddress,
  episodes: readonly SourceEpisode[],
): EpisodeAnchor {
  const captured = captureAnchor(address, episodes);
  return {
    originalTitle: captured.originalTitle ?? anchor.originalTitle,
    titleIsUnique: captured.originalTitle === null ? anchor.titleIsUnique : captured.titleIsUnique,
    airDay: captured.airDay ?? anchor.airDay,
    seasonSize: captured.seasonSize,
  };
}

export function refreshAnchorInPlace(
  row: { anchor: EpisodeAnchor; address: EpisodeAddress; verdict: AnchorVerdictType },
  episodes: readonly SourceEpisode[],
): EpisodeAnchor {
  return row.verdict === AnchorVerdict.MATCH
    ? refreshAnchor(row.anchor, row.address, episodes)
    : row.anchor;
}

export function isStillHere(verdict: AnchorVerdictType): boolean {
  return verdict === AnchorVerdict.MATCH || verdict === AnchorVerdict.WEAK_MATCH;
}

export function checkAnchor(
  anchor: EpisodeAnchor,
  address: EpisodeAddress,
  listing: EpisodeListing,
): AnchorCheck {
  const { episodes } = listing;
  const here = episodes.find((episode) => isSameAddress(episode, address)) ?? null;
  const sameTitle = findByTitle(anchor.originalTitle, episodes);
  const foundAt = anchor.titleIsUnique && sameTitle.length === 1 ? sameTitle[0] : null;

  if (here === null) return { verdict: AnchorVerdict.GONE, foundAt };
  if (foundAt !== null) {
    return { verdict: foundAt === here ? AnchorVerdict.MATCH : AnchorVerdict.MISMATCH, foundAt };
  }
  if (movedAway(anchor, here, listing)) return { verdict: AnchorVerdict.MISMATCH, foundAt: null };
  const lostTitle = toTitleKey(anchor.originalTitle) !== null && !sameTitle.includes(here);
  if (lostTitle && findByTitle(here.originalTitle, episodes).length === 1) {
    return { verdict: checkRenamed(anchor, here, listing), foundAt: null };
  }
  if (cameFromElsewhere(here, listing)) return { verdict: AnchorVerdict.MISMATCH, foundAt: null };
  return { verdict: checkWithoutTitles(anchor, here, episodes), foundAt: null };
}

function checkRenamed(
  anchor: EpisodeAnchor,
  here: SourceEpisode,
  listing: EpisodeListing,
): AnchorVerdictType {
  const airedOnSameDay = findOnlyAiredOn(anchor.airDay, listing.episodes) === here;
  return airedOnSameDay && !cameFromElsewhere(here, listing)
    ? AnchorVerdict.MATCH
    : AnchorVerdict.MISMATCH;
}

function movedAway(
  { originalTitle }: EpisodeAnchor,
  here: SourceEpisode,
  { episodes, previousEpisodes }: EpisodeListing,
): boolean {
  const now = findByTitle(originalTitle, episodes);
  const before = findByTitle(originalTitle, previousEpisodes);
  return now.length > 0 && now.length >= before.length && !now.includes(here);
}

function cameFromElsewhere(
  here: SourceEpisode,
  { episodes, previousEpisodes }: EpisodeListing,
): boolean {
  const now = findByTitle(here.originalTitle, episodes);
  const before = findByTitle(here.originalTitle, previousEpisodes);
  return (
    before.length > 0 &&
    before.length >= now.length &&
    !before.some((episode) => isSameAddress(episode, here))
  );
}

function checkWithoutTitles(
  anchor: EpisodeAnchor,
  here: SourceEpisode,
  episodes: readonly SourceEpisode[],
): AnchorVerdictType {
  const airedOnDay = findOnlyAiredOn(anchor.airDay, episodes);
  if (airedOnDay !== null) {
    return airedOnDay === here ? AnchorVerdict.MATCH : AnchorVerdict.SUSPECT;
  }
  return countSeason(here.seasonNumber, episodes) === anchor.seasonSize
    ? AnchorVerdict.WEAK_MATCH
    : AnchorVerdict.SUSPECT;
}

function findOnlyAiredOn(
  day: string | null,
  episodes: readonly SourceEpisode[],
): SourceEpisode | null {
  if (day === null) return null;
  const aired = episodes.filter((episode) => episode.airDay === day);
  return aired.length === 1 ? aired[0] : null;
}

function findByTitle(title: string | null, episodes: readonly SourceEpisode[]): SourceEpisode[] {
  const key = toTitleKey(title);
  if (key === null) return [];
  return episodes.filter((episode) => toTitleKey(episode.originalTitle) === key);
}

function toTitleKey(title: string | null): string | null {
  const picked = pickSourceEpisodeTitle(title);
  return picked === null ? null : cleanSingleLine(picked).toLowerCase();
}

function countSeason(seasonNumber: number, episodes: readonly SourceEpisode[]): number {
  return episodes.filter((episode) => episode.seasonNumber === seasonNumber).length;
}

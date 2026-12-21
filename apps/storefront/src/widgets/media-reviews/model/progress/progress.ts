import type { AuthorProgress, MediaType, SpoilerLevel } from '@/shared/api';
import { interpolate, type Dictionary } from '@/shared/i18n';

export type ViewerProgress = AuthorProgress | null | undefined;

interface EpisodePosition {
  season: number;
  episode: number;
}

function positionOf({ season, episode }: Pick<AuthorProgress, 'season' | 'episode'>) {
  return season === null || episode === null ? null : { season, episode };
}

function isPast(a: EpisodePosition, b: EpisodePosition): boolean {
  return a.season === b.season ? a.episode > b.episode : a.season > b.season;
}

function hasReached(viewer: AuthorProgress, position: EpisodePosition): boolean {
  if (viewer.finished) return true;
  const reached = positionOf(viewer);
  return reached !== null && !isPast(position, reached);
}

export function isAhead(author: AuthorProgress, viewer: ViewerProgress): boolean {
  if (viewer === undefined) return false;
  if (viewer === null) return true;
  if (author.finished) return !viewer.finished;
  const position = positionOf(author);
  return position !== null && !hasReached(viewer, position);
}

export function showsProgress(author: AuthorProgress, viewer: ViewerProgress): boolean {
  return author.finished || (positionOf(author) !== null && isAhead(author, viewer));
}

export function isSpoilerHidden(spoiler: SpoilerLevel | null, viewer: ViewerProgress): boolean {
  if (!spoiler) return false;
  if (!viewer || spoiler.kind === 'unknown') return true;
  if (viewer.finished) return false;
  const position = spoiler.kind === 'episode' ? positionOf(spoiler) : null;
  return position === null || !hasReached(viewer, position);
}

function codeOf(progress: Pick<AuthorProgress, 'season' | 'episode'>, dict: Dictionary) {
  const position = positionOf(progress);
  return position ? interpolate(dict.reviews.progress.episode, { ...position }) : '';
}

export interface ProgressLabel {
  full: string;
  short: string;
  spoken: string;
}

export function progressLabel(
  progress: AuthorProgress,
  mediaType: MediaType,
  dict: Dictionary,
): ProgressLabel {
  const copy = dict.reviews.progress;
  if (progress.finished) return mediaType === 'movie' ? copy.movie : copy.finished;
  const code = codeOf(progress, dict);
  return {
    full: interpolate(copy.watching.full, { episode: code }),
    short: code,
    spoken: interpolate(copy.watching.spoken, {
      season: progress.season ?? '',
      episode: progress.episode ?? '',
    }),
  };
}

export function spoilerLabel(spoiler: SpoilerLevel, mediaType: MediaType, dict: Dictionary) {
  const copy = dict.reviews.spoiler;
  if (spoiler.kind === 'unknown') return copy.unknown;
  if (spoiler.kind === 'finished') return mediaType === 'movie' ? copy.movie : copy.finale;
  return interpolate(copy.episode, { episode: codeOf(spoiler, dict) });
}

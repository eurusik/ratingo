import type {
  DetailFixField,
  FixField,
  LoggedTrailer,
  Revision,
  RevisionDetails,
  RevisionPicture,
  RevisionStill,
  TrailerChangeKind,
} from '@/shared/api';

export const UNKNOWN_FIELD = { field: 'media.fromTheFuture' as FixField };

export function revisionPicture(path: string, language: string | null = null): RevisionPicture {
  const at = (size: string) => `https://image.tmdb.org/t/p/${size}${path}`;
  return {
    image: {
      thumb: at('w154'),
      small: at('w342'),
      medium: at('w500'),
      large: at('w780'),
      original: at('original'),
    },
    language,
  };
}

export const POSTER_CHANGE = {
  field: 'media.posterPath',
  seasonNumber: null,
  episodeNumber: null,
  textBefore: null,
  textAfter: null,
  pictureBefore: revisionPicture('/old.jpg'),
  pictureAfter: revisionPicture('/new.jpg', 'uk'),
} as const satisfies Partial<Revision>;

export function revision(changes: Partial<Revision> = {}): Revision {
  return {
    id: 'change-1',
    origin: 'direct',
    title: { id: 'show', type: 'show', slug: 'quiet-shore', title: 'Тихий берег', poster: null },
    seasonNumber: 1,
    episodeNumber: 2,
    field: 'episode.title',
    textBefore: 'Pilot',
    pictureBefore: null,
    isBeforeOurs: false,
    textAfter: 'Пілот',
    pictureAfter: null,
    isAfterOurs: true,
    trailer: null,
    still: null,
    actor: { id: 'oksana', username: 'oksana', avatarUrl: null, isProfilePublic: true },
    reason: null,
    isReverted: false,
    createdAt: '2026-12-28T11:57:00.000Z',
    ...changes,
  };
}

export function revisionDetails(changes: Partial<RevisionDetails> = {}): RevisionDetails {
  return {
    ...revision(),
    headSeq: 1,
    laterChanges: [],
    canRevert: true,
    needsReason: false,
    allowedReasons: ['official_translation', 'other'],
    restoredPicture: null,
    restoredTrailer: null,
    ...changes,
  };
}

export function trailerChange(
  kind: TrailerChangeKind,
  before: LoggedTrailer | null,
  after: LoggedTrailer | null,
): Partial<Revision> {
  return {
    field: 'media.videos',
    origin: kind === 'returned' ? 'revert' : 'direct',
    seasonNumber: null,
    episodeNumber: null,
    textBefore: null,
    textAfter: null,
    trailer: { key: 'uktrailer01', kind, before, after },
  };
}

export function stillChange(kind: RevisionStill['kind'], path = '/still.jpg'): Partial<Revision> {
  return {
    field: 'media.stills',
    seasonNumber: null,
    episodeNumber: null,
    textBefore: null,
    textAfter: null,
    still: { image: revisionPicture(path).image, kind },
  };
}

export function detailChange(
  field: DetailFixField,
  textBefore: string | null,
  textAfter: string | null,
): Partial<Revision> {
  return { field, seasonNumber: null, episodeNumber: null, textBefore, textAfter };
}

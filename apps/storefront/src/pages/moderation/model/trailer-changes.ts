import { nameOfLanguage } from '@/entities/fix';
import type {
  LoggedTrailer,
  Revision,
  RevisionDetails,
  RevisionTrailer,
  TrailerChangeKind,
} from '@/shared/api';
import { interpolate, type Dictionary, type Locale } from '@/shared/i18n';

type ShownTrailerChange = TrailerChangeKind | 'removed';

interface NamedTrailer extends LoggedTrailer {
  key: string;
}

function named(key: string, trailer: LoggedTrailer | null): NamedTrailer | null {
  return trailer && { key, ...trailer };
}

export function trailerChangeOf({ kind, after }: RevisionTrailer): ShownTrailerChange {
  return kind === 'returned' && !after ? 'removed' : kind;
}

function changedTrailerOf({ trailer }: Pick<Revision, 'trailer'>): NamedTrailer | null {
  return trailer && named(trailer.key, trailer.after ?? trailer.before);
}

export function trailerSummary(trailer: RevisionTrailer, dict: Dictionary, locale: Locale): string {
  const copy = dict.moderation.changes.trailer;
  const { before, after } = trailer;
  const change = trailerChangeOf(trailer);
  const name = (after ?? before)?.name ?? '';
  if (change !== 'edited' || !before || !after) return interpolate(copy[change], { name });

  const isRenamed = before.name !== after.name;
  const hasNewLanguage = before.language !== after.language;
  if (isRenamed && !hasNewLanguage) {
    return interpolate(copy.renamed, { before: before.name, after: after.name });
  }
  if (hasNewLanguage && !isRenamed) {
    return interpolate(copy.language, {
      before: nameOfLanguage(before.language, 'trailer', dict, locale),
      after: nameOfLanguage(after.language, 'trailer', dict, locale),
    });
  }
  return interpolate(copy.edited, { name });
}

interface TrailerRevert {
  isRemoval: boolean;
  trailer: NamedTrailer | null;
}

export function trailerRevertOf(details: RevisionDetails): TrailerRevert {
  const { trailer, restoredTrailer, laterChanges } = details;
  const willBeShown = restoredTrailer !== null && !restoredTrailer.isHidden;
  if (trailer && willBeShown) {
    return { isRemoval: false, trailer: named(trailer.key, restoredTrailer) };
  }
  return { isRemoval: true, trailer: changedTrailerOf(laterChanges.at(-1) ?? details) };
}

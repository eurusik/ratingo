import { isKnownField, textKindOf } from '@/features/fix-text';
import type { Revision } from '@/shared/api';
import { interpolate, type Dictionary } from '@/shared/i18n';

type ModerationDictionary = Dictionary['moderation'];
type SiteOrigin = keyof ModerationDictionary['changes']['site'];

function siteOriginOf({ origin }: Revision): SiteOrigin | null {
  return origin === 'relocate' || origin === 'detach' || origin === 'reattach' ? origin : null;
}

export function revisionPlace(
  { title, seasonNumber, episodeNumber }: Revision,
  { changes }: ModerationDictionary,
): string {
  if (seasonNumber === null || episodeNumber === null) return title.title;
  return interpolate(changes.episodePlace, {
    title: title.title,
    season: seasonNumber,
    episode: episodeNumber,
  });
}

export function revisionSummary(revision: Revision, { changes }: ModerationDictionary): string {
  const { field, origin, textBefore, textAfter, isAfterOurs } = revision;
  if (!isKnownField(field)) return changes.unknown;
  const kind = textKindOf(field);
  const siteOrigin = siteOriginOf(revision);
  if (siteOrigin) return changes.site[siteOrigin][kind];
  const after = textAfter ?? '';
  if (origin === 'revert') return interpolate(changes.restored[kind], { after });
  if (!isAfterOurs) return changes.cleared[kind];
  if (!textBefore) return interpolate(changes.added[kind], { after });
  if (kind === 'overview' || !textAfter) return changes.changed[kind];
  return interpolate(changes.titleChange, { before: textBefore, after: textAfter });
}

export function revisionAuthor(revision: Revision, { changes }: ModerationDictionary): string {
  if (revision.actor) return revision.actor.username;
  return siteOriginOf(revision) ? changes.bySite : changes.unknownAuthor;
}

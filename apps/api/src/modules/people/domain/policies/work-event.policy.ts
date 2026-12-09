import { WORK_EVENT_KIND } from '../constants/work-event-kind';
import {
  ANNOUNCED_EVENT_DEDUPE_KEY,
  UNKNOWN_TITLE_ASSUMED_STATUS,
} from '../constants/work-event.constants';
import { type PersonCredit } from '../entities/person-credit';
import { type PersonWorkEvent } from '../entities/person-work-event';
import {
  comparePersonCreditKeys,
  personCreditKeyOf,
  type PersonCreditKey,
} from '../utils/person-credit-key';

import { isNewWork } from './new-work.policy';

export interface WorkEventAuthor {
  id: string;
  isAdult: boolean;
}

export type CatalogStatuses = ReadonlyMap<string, string | null>;

export interface AnnouncedEventsInput {
  person: WorkEventAuthor;
  credits: readonly PersonCredit[];
  catalogStatuses: CatalogStatuses;
  now: Date;
}

export function announcedEventsOf({
  person,
  credits,
  catalogStatuses,
  now,
}: AnnouncedEventsInput): PersonWorkEvent[] {
  return credits.flatMap((credit) => {
    const key = personCreditKeyOf(credit);
    if (credit.releaseDate === null && !catalogStatuses.has(key)) {
      return [];
    }
    const catalogStatus = catalogStatuses.get(key) ?? null;
    return isNewWork({ credit, isAdult: person.isAdult, catalogStatus, now })
      ? [announcedEventOf(person.id, credit, catalogStatus, now)]
      : [];
  });
}

export function isTitleImportCandidate(credit: PersonCredit, isAdult: boolean, now: Date): boolean {
  const catalogStatus = credit.releaseDate === null ? UNKNOWN_TITLE_ASSUMED_STATUS : null;
  return isNewWork({ credit, isAdult, catalogStatus, now });
}

export function pickTitleImports(
  eventTitles: readonly PersonCreditKey[],
  openCredits: readonly PersonCredit[],
  limit: number,
): PersonCreditKey[] {
  const byPopularity = [...openCredits].sort(
    (a, b) => (b.popularity ?? -1) - (a.popularity ?? -1) || comparePersonCreditKeys(a, b),
  );
  const picked = new Map<string, PersonCreditKey>();
  for (const { mediaType, titleTmdbId } of [
    ...[...eventTitles].sort(comparePersonCreditKeys),
    ...byPopularity,
  ]) {
    if (picked.size >= limit) {
      break;
    }
    picked.set(personCreditKeyOf({ mediaType, titleTmdbId }), { mediaType, titleTmdbId });
  }
  return [...picked.values()];
}

function announcedEventOf(
  personId: string,
  credit: PersonCredit,
  titleStatus: string | null,
  occurredAt: Date,
): PersonWorkEvent {
  return {
    personId,
    mediaType: credit.mediaType,
    titleTmdbId: credit.titleTmdbId,
    kind: WORK_EVENT_KIND.ANNOUNCED,
    dedupeKey: ANNOUNCED_EVENT_DEDUPE_KEY,
    creditGroups: credit.creditGroups,
    jobs: credit.jobs,
    character: credit.character,
    title: credit.title,
    posterPath: credit.posterPath,
    releaseDate: credit.releaseDate,
    titleStatus,
    occurredAt,
  };
}

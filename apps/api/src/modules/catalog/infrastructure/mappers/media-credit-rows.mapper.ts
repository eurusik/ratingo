import { type InferInsertModel, type InferSelectModel } from 'drizzle-orm';

import type * as schema from '@/database/schema';
import {
  type CreditedPerson,
  type TitleCastCredit,
  type TitleCredits,
  type TitleCrewCredit,
} from '@/modules/catalog/domain/types/title-credits.types';
import {
  type Credits,
  type FullCastCredit,
  type FullCrewCredit,
  MEDIA_CREDIT_KIND,
} from '@/modules/shared/contracts';

import { type StoredPeople } from '../queries/shared/credited-people.query';

const UNKNOWN_SHORT_CHARACTER = 'Unknown';

export type MediaItemCreditInsert = InferInsertModel<typeof schema.mediaItemCredits>;
export type MediaItemCreditRow = InferSelectModel<typeof schema.mediaItemCredits>;

export function toCastInserts(
  mediaItemId: string,
  cast: readonly FullCastCredit[],
): MediaItemCreditInsert[] {
  return cast.map((credit, position) => ({
    mediaItemId,
    kind: MEDIA_CREDIT_KIND.CAST,
    position,
    personTmdbId: credit.personTmdbId,
    name: credit.name,
    originalName: credit.originalName,
    profilePath: credit.profilePath,
    characters: [...credit.characters],
    billingOrder: credit.billingOrder,
    episodeCount: credit.episodeCount,
    department: null,
    job: null,
  }));
}

export function toCrewInserts(
  mediaItemId: string,
  crew: readonly FullCrewCredit[],
): MediaItemCreditInsert[] {
  return crew.map((credit, position) => ({
    mediaItemId,
    kind: MEDIA_CREDIT_KIND.CREW,
    position,
    personTmdbId: credit.personTmdbId,
    name: credit.name,
    originalName: credit.originalName,
    profilePath: credit.profilePath,
    characters: null,
    billingOrder: null,
    episodeCount: credit.episodeCount,
    department: credit.department,
    job: credit.job,
  }));
}

export function sameCreditRows(
  stored: readonly MediaItemCreditRow[],
  next: readonly MediaItemCreditInsert[],
): boolean {
  return (
    stored.length === next.length &&
    stored.every((row, index) => creditRowKey(row) === creditRowKey(next[index]))
  );
}

function creditRowKey(row: MediaItemCreditInsert): string {
  return JSON.stringify([
    row.position,
    row.personTmdbId,
    row.name,
    row.originalName ?? null,
    row.profilePath ?? null,
    row.characters ?? null,
    row.billingOrder ?? null,
    row.episodeCount ?? null,
    row.department ?? null,
    row.job ?? null,
  ]);
}

export function toTitleCredits(
  rows: readonly MediaItemCreditRow[],
  people: StoredPeople,
): TitleCredits {
  return {
    cast: rows.flatMap((row) =>
      row.kind === MEDIA_CREDIT_KIND.CAST
        ? [
            {
              ...storedRowPerson(row, people),
              position: row.position,
              characters: row.characters ?? [],
              billingOrder: row.billingOrder,
              episodeCount: row.episodeCount,
            },
          ]
        : [],
    ),
    crew: rows.flatMap((row) =>
      row.kind === MEDIA_CREDIT_KIND.CREW && row.job !== null
        ? [
            {
              ...storedRowPerson(row, people),
              position: row.position,
              department: row.department,
              job: row.job,
              episodeCount: row.episodeCount,
            },
          ]
        : [],
    ),
  };
}

export function shortCastCredits(credits: Credits | null, people: StoredPeople): TitleCastCredit[] {
  return (credits?.cast ?? []).map((member, position) => ({
    ...withStoredPerson({ ...member, originalName: null }, people),
    position,
    characters:
      member.character && member.character !== UNKNOWN_SHORT_CHARACTER ? [member.character] : [],
    billingOrder: member.order,
    episodeCount: null,
  }));
}

export function shortCrewCredits(credits: Credits | null, people: StoredPeople): TitleCrewCredit[] {
  return (credits?.crew ?? []).map((member, position) => ({
    ...withStoredPerson({ ...member, originalName: null }, people),
    position,
    department: member.department,
    job: member.job,
    episodeCount: null,
  }));
}

function withStoredPerson(
  credited: Omit<CreditedPerson, 'isStub'>,
  people: StoredPeople,
): CreditedPerson {
  const stored = people.get(credited.tmdbId);
  return {
    tmdbId: credited.tmdbId,
    name: stored?.name ?? credited.name,
    originalName: credited.originalName,
    profilePath: stored?.profilePath ?? credited.profilePath,
    isStub: stored?.isStub ?? true,
  };
}

function storedRowPerson(row: MediaItemCreditRow, people: StoredPeople): CreditedPerson {
  return withStoredPerson(
    {
      tmdbId: row.personTmdbId,
      name: row.name,
      originalName: row.originalName,
      profilePath: row.profilePath,
    },
    people,
  );
}

import { PERSON_STUB_BACKFILL_VERSION } from '../constants/person-sync.constants';

export function buildSyncPersonJobId(tmdbId: number, utcDayId: string): string {
  return `sync-person_${tmdbId}_${utcDayId}`;
}

export function buildPersonStubBackfillJobId(): string {
  return `backfill-person-stubs_v${PERSON_STUB_BACKFILL_VERSION}`;
}

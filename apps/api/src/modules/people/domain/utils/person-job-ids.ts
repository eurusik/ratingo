import { PERSON_DOC_BACKFILL_VERSION } from '../constants/person-document.constants';
import { PERSON_STUB_BACKFILL_VERSION } from '../constants/person-sync.constants';
import { type PersonSyncReason } from '../ports/person-sync-queue.port';

export function buildSyncPersonJobId(
  tmdbId: number,
  reason: PersonSyncReason,
  utcDayId: string,
): string {
  return `sync-person_${tmdbId}_${reason}_${utcDayId}`;
}

export function buildPersonStubBackfillJobId(): string {
  return `backfill-person-stubs_v${PERSON_STUB_BACKFILL_VERSION}`;
}

export function buildPersonDocBackfillJobId(): string {
  return `backfill-person-docs_v${PERSON_DOC_BACKFILL_VERSION}`;
}

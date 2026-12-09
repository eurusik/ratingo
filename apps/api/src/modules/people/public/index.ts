export {
  CREDIT_GROUP,
  CREDIT_GROUP_VALUES,
  type CreditGroup,
} from '../domain/constants/credit-group';
export { WORK_EVENT_KIND, type WorkEventKind } from '../domain/constants/work-event-kind';
export type { Person, PersonStub } from '../domain/entities/person';
export type { PersonCredit } from '../domain/entities/person-credit';
export type { PersonFollow } from '../domain/entities/person-follow';
export type { PersonWorkEvent } from '../domain/entities/person-work-event';
export {
  PERSON_METADATA_PORT,
  type IPersonMetadataPort,
} from '../domain/ports/person-metadata.port';
export {
  PERSON_REPOSITORY,
  type IPersonRepository,
  type PersonDetails,
} from '../domain/repositories/person.repository.interface';
export {
  PERSON_CREDIT_REPOSITORY,
  type IPersonCreditRepository,
} from '../domain/repositories/person-credit.repository.interface';
export type { PersonCreditDiff } from '../domain/policies/person-credit-diff.policy';
export type { PersonCreditKey } from '../domain/utils/person-credit-key';
export {
  PERSON_ENRICHMENT_PORT,
  type IPersonEnrichmentPort,
} from '../domain/ports/person-enrichment.port';
export {
  PERSON_SYNC_QUEUE_PORT,
  PERSON_SYNC_REASON,
  type IPersonSyncQueuePort,
  type PersonSyncReason,
} from '../domain/ports/person-sync-queue.port';
export { PersonSyncService } from '../application/services/person-sync.service';
export { PersonStubService } from '../application/services/person-stub.service';
export { FollowedPeopleSyncService } from '../application/services/followed-people-sync.service';
export { PersonCreditsCleanupService } from '../application/services/person-credits-cleanup.service';
export {
  PERSON_WORK_NOTIFIER_PORT,
  type IPersonWorkNotifierPort,
} from '../domain/ports/person-work-notifier.port';

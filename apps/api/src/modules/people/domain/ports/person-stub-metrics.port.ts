import { type PersonStubShadowOutcome } from '../constants/person-stub.constants';

export interface IPersonStubMetrics {
  recordShadow(outcome: PersonStubShadowOutcome): void;
  recordCleanup(deleted: number): void;
}

export const PERSON_STUB_METRICS_PORT = Symbol('PERSON_STUB_METRICS_PORT');

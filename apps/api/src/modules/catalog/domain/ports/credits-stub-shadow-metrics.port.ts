import { type CreditsStubShadowOutcome } from '../constants/credits-stub-shadow.constants';

export interface ICreditsStubShadowMetrics {
  record(outcome: CreditsStubShadowOutcome): void;
}

export const CREDITS_STUB_SHADOW_METRICS_PORT = Symbol('CREDITS_STUB_SHADOW_METRICS_PORT');

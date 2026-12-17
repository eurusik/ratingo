import {
  type PersonDocBackfillOutcome,
  type PersonDocShadowOutcome,
  type PersonDocShadowSurface,
  type PersonDocumentWriteOutcome,
} from '../constants/person-document.constants';

export interface IPersonDocumentMetrics {
  recordWrite(outcome: PersonDocumentWriteOutcome): void;
  recordBackfill(outcome: PersonDocBackfillOutcome, documents: number): void;
  recordShadow(surface: PersonDocShadowSurface, outcome: PersonDocShadowOutcome): void;
}

export const PERSON_DOCUMENT_METRICS_PORT = Symbol('PERSON_DOCUMENT_METRICS_PORT');

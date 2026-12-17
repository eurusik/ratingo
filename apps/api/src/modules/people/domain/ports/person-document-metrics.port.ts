import {
  type PersonDocBackfillOutcome,
  type PersonDocumentWriteOutcome,
} from '../constants/person-document.constants';

export interface IPersonDocumentMetrics {
  recordWrite(outcome: PersonDocumentWriteOutcome): void;
  recordBackfill(outcome: PersonDocBackfillOutcome, documents: number): void;
}

export const PERSON_DOCUMENT_METRICS_PORT = Symbol('PERSON_DOCUMENT_METRICS_PORT');

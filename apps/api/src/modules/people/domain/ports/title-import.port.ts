import { type PersonCreditKey } from '../utils/person-credit-key';

export interface ITitleImportPort {
  requestImports(titles: readonly PersonCreditKey[]): Promise<void>;
}

export const TITLE_IMPORT_PORT = Symbol('TITLE_IMPORT_PORT');

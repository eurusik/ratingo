export interface ICatalogLanguages {
  listBlockedLanguages(): Promise<readonly string[]>;
}

export const CATALOG_LANGUAGES_PORT = Symbol('CATALOG_LANGUAGES_PORT');

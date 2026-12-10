export class WikiLookupDeadlineError extends Error {
  readonly code = 'WIKI_LOOKUP_DEADLINE';

  constructor(readonly wikidataId: string) {
    super(`Wikipedia lookup for ${wikidataId} ran out of time`);
    this.name = 'WikiLookupDeadlineError';
  }
}

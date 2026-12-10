export function queryChain(result: unknown) {
  const builder: Record<string, jest.Mock | ((...args: never[]) => unknown)> = {};
  for (const method of [
    'select',
    'from',
    'leftJoin',
    'where',
    'groupBy',
    'orderBy',
    'limit',
    'offset',
    'as',
  ]) {
    builder[method] = jest.fn().mockReturnValue(builder);
  }
  builder.then = (resolve: never, reject: never) => Promise.resolve(result).then(resolve, reject);
  return builder as Record<string, jest.Mock> & PromiseLike<unknown>;
}

export function creditRow(overrides: Record<string, unknown> = {}) {
  return {
    mediaType: 'movie',
    titleTmdbId: 1,
    creditGroups: ['acting'],
    jobs: null,
    character: null,
    title: 'T',
    originalTitle: null,
    posterPath: null,
    releaseDate: '2020-01-01',
    episodeCount: null,
    billingOrder: null,
    genreIds: null,
    voteCount: null,
    voteAverage: null,
    popularity: null,
    knownForRank: null,
    isBaseline: false,
    mediaItemId: null,
    mediaSlug: null,
    titleStatus: null,
    ratingImdb: null,
    ratingRottenTomatoes: null,
    ratingoScore: null,
    qualityScore: null,
    popularityScore: null,
    watchersCount: null,
    totalWatchers: null,
    ...overrides,
  };
}

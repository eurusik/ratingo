export interface TvMazeShowLookup {
  imdbId: string | null;
  title: string;
  originalTitle: string | null;
  sourceOriginalTitle?: string;
  releaseDate: Date | null;
}

export interface StoredTvMazeShowLookup extends TvMazeShowLookup {
  mediaItemId: string;
}

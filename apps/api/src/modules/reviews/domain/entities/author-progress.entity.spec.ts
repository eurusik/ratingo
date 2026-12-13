import {
  toSpoilerLevel,
  hasKnownProgress,
  UNKNOWN_AUTHOR_PROGRESS,
  visibleAuthorProgress,
} from './author-progress.entity';

describe('toSpoilerLevel', () => {
  it('returns null when the text has no spoiler', () => {
    expect(toSpoilerLevel(false, { season: 2, episode: 8, finished: false })).toBeNull();
  });

  it('pins the spoiler to the episode the author had reached', () => {
    expect(toSpoilerLevel(true, { season: 2, episode: 8, finished: false })).toEqual({
      kind: 'episode',
      season: 2,
      episode: 8,
    });
  });

  it('asks the viewer to finish the title when the author had finished it', () => {
    expect(toSpoilerLevel(true, { season: 3, episode: 10, finished: true })).toEqual({
      kind: 'finished',
    });
  });

  it('treats a finished movie as a finished title', () => {
    expect(toSpoilerLevel(true, { season: null, episode: null, finished: true })).toEqual({
      kind: 'finished',
    });
  });

  it('marks the level unknown when the author progress is unknown', () => {
    expect(toSpoilerLevel(true, UNKNOWN_AUTHOR_PROGRESS)).toEqual({ kind: 'unknown' });
  });

  it('marks the level unknown when only the season is known', () => {
    expect(toSpoilerLevel(true, { season: 2, episode: null, finished: false })).toEqual({
      kind: 'unknown',
    });
  });
});

describe('hasKnownProgress', () => {
  it('is false for the unknown snapshot', () => {
    expect(hasKnownProgress(UNKNOWN_AUTHOR_PROGRESS)).toBe(false);
  });

  it('is true for a finished title or a known episode', () => {
    expect(hasKnownProgress({ season: null, episode: null, finished: true })).toBe(true);
    expect(hasKnownProgress({ season: 1, episode: 3, finished: false })).toBe(true);
  });
});

describe('visibleAuthorProgress', () => {
  const snapshot = { season: 2, episode: 8, finished: false };
  const open = { isProfilePublic: true, showWatchHistory: true };

  it('shows a known snapshot of an open profile', () => {
    expect(visibleAuthorProgress(snapshot, open)).toEqual(snapshot);
  });

  it('hides it for a private profile or a hidden watch history', () => {
    expect(visibleAuthorProgress(snapshot, { ...open, isProfilePublic: false })).toBeNull();
    expect(visibleAuthorProgress(snapshot, { ...open, showWatchHistory: false })).toBeNull();
  });

  it('returns null instead of an empty snapshot', () => {
    expect(visibleAuthorProgress(UNKNOWN_AUTHOR_PROGRESS, open)).toBeNull();
  });
});

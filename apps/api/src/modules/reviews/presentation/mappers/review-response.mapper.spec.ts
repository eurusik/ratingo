import { toProgressFields, toReactionStateResponse } from './review-response.mapper';

const open = { isProfilePublic: true, showWatchHistory: true };

describe('toProgressFields', () => {
  it('pins a spoiler to the episode the author had reached', () => {
    expect(toProgressFields(true, { season: 2, episode: 7, finished: false }, open)).toEqual({
      authorProgress: { season: 2, episode: 7, finished: false },
      spoiler: { kind: 'episode', season: 2, episode: 7 },
    });
  });

  it('keeps a spoiler blurred until the viewer finishes when the author had finished', () => {
    expect(toProgressFields(true, { season: 5, episode: 16, finished: true }, open)).toEqual({
      authorProgress: { season: 5, episode: 16, finished: true },
      spoiler: { kind: 'finished', season: null, episode: null },
    });
  });

  it('blurs a spoiler for everyone when the author progress is unknown', () => {
    expect(toProgressFields(true, { season: null, episode: null, finished: false }, open)).toEqual({
      authorProgress: null,
      spoiler: { kind: 'unknown', season: null, episode: null },
    });
  });

  it('hides progress of a private author and blurs their spoiler for everyone', () => {
    expect(
      toProgressFields(
        true,
        { season: 1, episode: 2, finished: false },
        { isProfilePublic: true, showWatchHistory: false },
      ),
    ).toEqual({ authorProgress: null, spoiler: { kind: 'unknown', season: null, episode: null } });
  });

  it('has no spoiler level for a text without spoilers', () => {
    expect(toProgressFields(false, { season: 1, episode: 2, finished: false }, open).spoiler).toBe(
      null,
    );
  });
});

describe('toReactionStateResponse', () => {
  it('answers zero counts when nobody reacted', () => {
    expect(toReactionStateResponse(undefined)).toEqual({
      reactions: { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 0, think: 0 },
      reactorsCount: 0,
      myReactions: [],
    });
  });
});

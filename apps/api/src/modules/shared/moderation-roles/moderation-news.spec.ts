import { hasUnseenModerationNews, MODERATION_NEWS_SINCE } from './moderation-news';

const sinceNewsBy = (ms: number): Date => new Date(MODERATION_NEWS_SINCE.getTime() + ms);

describe('hasUnseenModerationNews', () => {
  it.each([
    { who: 'welcomed before the news', seenAt: sinceNewsBy(-1), expected: true },
    { who: 'welcomed at the moment of the news', seenAt: sinceNewsBy(0), expected: false },
    { who: 'welcomed after the news', seenAt: sinceNewsBy(1), expected: false },
    { who: 'not welcomed yet', seenAt: null, expected: false },
  ])('is $expected for a moderator $who', ({ seenAt, expected }) => {
    expect(hasUnseenModerationNews(seenAt)).toBe(expected);
  });
});

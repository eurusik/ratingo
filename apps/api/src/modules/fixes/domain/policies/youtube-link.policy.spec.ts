import * as fc from 'fast-check';

import { FixValueProblem } from '../errors/fix.errors';

import { parseYoutubeLink } from './youtube-link.policy';

const KEY = 'dQw4w9WgXcQ';
const keys = fc.stringMatching(/^[A-Za-z0-9_-]{11}$/);

function problemOf(link: string): unknown {
  try {
    return parseYoutubeLink(link);
  } catch (error) {
    return (error as { problem?: unknown }).problem;
  }
}

describe('parseYoutubeLink', () => {
  it.each([
    `https://www.youtube.com/watch?v=${KEY}`,
    `https://www.youtube.com/watch?app=desktop&v=${KEY}&list=PL1&t=42s`,
    `http://youtube.com/watch/?v=${KEY}`,
    `https://m.youtube.com/watch?v=${KEY}`,
    `https://music.youtube.com/watch?v=${KEY}`,
    `https://youtu.be/${KEY}?si=abc&t=10`,
    `youtu.be/${KEY}`,
    `youtube.com/watch?v=${KEY}`,
    `  https://youtu.be/${KEY}\n`,
    `HTTPS://YouTu.be/${KEY}`,
    `https://www.youtube.com/shorts/${KEY}`,
    `https://www.youtube.com/embed/${KEY}?autoplay=1`,
    `https://www.youtube.com/live/${KEY}`,
    `https://www.youtube.com/v/${KEY}`,
    `https://www.youtube-nocookie.com/embed/${KEY}`,
  ])('finds the video in %p', (link) => {
    expect(parseYoutubeLink(link)).toBe(KEY);
  });

  it.each([
    '',
    'трейлер',
    KEY,
    `https://vimeo.com/${KEY}`,
    `https://youtube.com.evil.test/watch?v=${KEY}`,
    `https://evil.test/?u=https://youtu.be/${KEY}`,
    `https://youtube.com@evil.test/watch?v=${KEY}`,
    `javascript:alert("youtube.com/watch?v=${KEY}")`,
    `ftp://youtube.com/watch?v=${KEY}`,
    'https://',
  ])('does not take %p for a link to YouTube', (link) => {
    expect(problemOf(link)).toBe(FixValueProblem.NOT_YOUTUBE_LINK);
  });

  it.each([
    'https://www.youtube.com/',
    'https://www.youtube.com/@HBO',
    'https://www.youtube.com/playlist?list=PL1',
    'https://www.youtube.com/watch',
    'https://www.youtube.com/watch?v=short',
    `https://www.youtube.com/watch?v=${KEY}x`,
    `https://www.youtube.com/results?v=${KEY}`,
    'https://youtu.be/',
    'https://youtu.be/%2e%2e%2fetc',
  ])('says that %p has no video', (link) => {
    expect(problemOf(link)).toBe(FixValueProblem.NO_VIDEO_IN_LINK);
  });

  it('finds every key and never returns anything else', () => {
    fc.assert(
      fc.property(keys, (key) => {
        expect(parseYoutubeLink(`https://youtu.be/${key}`)).toBe(key);
        expect(parseYoutubeLink(`https://www.youtube.com/watch?v=${key}`)).toBe(key);
      }),
    );
    fc.assert(
      fc.property(fc.oneof(fc.string(), fc.webUrl()), (link) => {
        expect([FixValueProblem.NOT_YOUTUBE_LINK, FixValueProblem.NO_VIDEO_IN_LINK]).toContain(
          problemOf(link),
        );
      }),
    );
  });
});

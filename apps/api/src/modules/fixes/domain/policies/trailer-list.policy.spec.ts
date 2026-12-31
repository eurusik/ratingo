import * as fc from 'fast-check';

import { VideoSiteEnum, VideoTypeEnum } from '@/common/enums/video.enum';

import { MAX_SHOWN_TRAILERS } from '../constants/trailer.constants';
import type { SourceVideo, TrailerValue } from '../entities/trailer.entity';

import {
  isSameVideoList,
  listTrailers,
  materializeTrailers,
  type TrailerSources,
} from './trailer-list.policy';

function video(key: string, language = 'en', over: Partial<SourceVideo> = {}): SourceVideo {
  return {
    key,
    name: `Trailer ${key}`,
    site: VideoSiteEnum.YOUTUBE,
    type: VideoTypeEnum.TRAILER,
    official: true,
    language,
    country: 'US',
    ...over,
  };
}

function edit(language: string, over: Partial<TrailerValue> = {}): TrailerValue {
  return { isAdded: false, isHidden: false, name: 'Наша назва', language, ...over };
}

function sources(
  source: SourceVideo[],
  edits: Record<string, TrailerValue> = {},
  originalLanguage: string | null = 'ja',
): TrailerSources {
  return { source, edits: new Map(Object.entries(edits)), originalLanguage };
}

const keysOf = (videos: readonly { key: string }[]): string[] => videos.map(({ key }) => key);

describe('materializeTrailers', () => {
  it('puts the site language first, then the original one, then the rest as they were', () => {
    const list = materializeTrailers(
      sources([video('en1'), video('ja1', 'ja'), video('en2'), video('uk1', 'uk')], {
        added: edit('uk', { isAdded: true }),
      }),
    );

    expect(keysOf(list)).toEqual(['uk1', 'added', 'ja1', 'en1', 'en2']);
  });

  it('renames, hides and adds, and keeps the rest of a video of the source', () => {
    const list = materializeTrailers(
      sources([video('a'), video('b')], {
        a: edit('en', { name: 'Тизер' }),
        b: edit('en', { isHidden: true }),
        c: edit('de', { isAdded: true, name: 'Neu' }),
      }),
    );

    expect(list).toEqual([
      { ...video('a'), name: 'Тизер' },
      {
        key: 'c',
        name: 'Neu',
        language: 'de',
        site: VideoSiteEnum.YOUTUBE,
        type: VideoTypeEnum.TRAILER,
        official: false,
      },
    ]);
  });

  it('forgets an edit of a trailer that the source has dropped and keeps an added one', () => {
    const list = materializeTrailers(
      sources([], { gone: edit('uk'), added: edit('uk', { isAdded: true }) }),
    );

    expect(keysOf(list)).toEqual(['added']);
  });

  it('shows one row when the source starts to send a video that was added here', () => {
    const list = materializeTrailers(
      sources([video('same')], { same: edit('uk', { isAdded: true }) }),
    );

    expect(list).toEqual([{ ...video('same', 'uk'), name: 'Наша назва' }]);
  });

  it('drops trailers of the source first when there are too many', () => {
    const added = Object.fromEntries(
      Array.from({ length: 5 }, (_, index) => [`added${index}`, edit('en', { isAdded: true })]),
    );
    const list = materializeTrailers(
      sources([video('uk1', 'uk'), video('en1'), video('en2')], added),
    );

    expect(keysOf(list)).toEqual(['uk1', ...Object.keys(added)]);
  });

  it('does not touch a video of another site with the same key', () => {
    const vimeo = video('same', 'en', { site: VideoSiteEnum.VIMEO });
    const hidden = sources([vimeo, video('same')], { same: edit('en', { isHidden: true }) });

    expect(materializeTrailers(hidden)).toEqual([vimeo]);
  });

  const videos = fc.uniqueArray(
    fc.record({
      key: fc.constantFrom('a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'),
      language: fc.constantFrom('uk', 'en', 'ja', 'de'),
    }),
    { selector: ({ key }) => key },
  );
  const edits = fc.dictionary(
    fc.constantFrom('a', 'b', 'c', 'x', 'y'),
    fc.record({
      isAdded: fc.boolean(),
      isHidden: fc.boolean(),
      name: fc.string({ minLength: 1 }),
      language: fc.constantFrom('uk', 'en', 'de'),
    }),
  );

  it('is exactly the source while nobody has edited anything', () => {
    fc.assert(
      fc.property(videos, (list) => {
        const source = list.map(({ key, language }) => video(key, language));
        expect(materializeTrailers(sources(source))).toEqual(source);
      }),
    );
  });

  it('never shows a hidden trailer, a repeat or too many, and keeps the order of languages', () => {
    fc.assert(
      fc.property(videos, edits, (list, ours) => {
        const source = list.map(({ key, language }) => video(key, language));
        const shown = materializeTrailers(sources(source, ours));
        fc.pre(Object.keys(ours).length > 0);
        expect(shown.some(({ key }) => key in ours && ours[key].isHidden)).toBe(false);
        expect(new Set(keysOf(shown)).size).toBe(shown.length);
        expect(shown.length).toBeLessThanOrEqual(MAX_SHOWN_TRAILERS);
        const ranks = shown
          .map(({ language }) => ['uk', 'ja'].indexOf(language))
          .map((rank) => (rank === -1 ? 2 : rank));
        expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
      }),
    );
  });
});

describe('listTrailers', () => {
  it('tells what was added, edited and hidden', () => {
    const { shown, hidden } = listTrailers(
      sources([video('a'), video('b'), video('c')], {
        a: edit('en', { name: 'Trailer a' }),
        b: edit('uk'),
        c: edit('en', { isHidden: true, name: 'Trailer c' }),
        d: edit('en', { isAdded: true }),
        e: edit('en', { isAdded: true, isHidden: true }),
        gone: edit('en', { isHidden: true }),
      }),
    );

    expect(shown).toEqual([
      { key: 'b', name: 'Наша назва', language: 'uk', isAdded: false, isEdited: true },
      { key: 'a', name: 'Trailer a', language: 'en', isAdded: false, isEdited: false },
      { key: 'd', name: 'Наша назва', language: 'en', isAdded: true, isEdited: false },
    ]);
    expect(keysOf(hidden)).toEqual(['c', 'e']);
    expect(hidden.map(({ isEdited }) => isEdited)).toEqual([false, false]);
  });
});

describe('isSameVideoList', () => {
  it('compares what the videos say, not the order of their properties', () => {
    const { key, ...rest } = video('a');

    expect(isSameVideoList([video('a')], [{ ...rest, key }])).toBe(true);
    expect(isSameVideoList([video('a')], [video('a', 'uk')])).toBe(false);
    expect(isSameVideoList([video('a'), video('b')], [video('b'), video('a')])).toBe(false);
    expect(isSameVideoList([video('a')], [])).toBe(false);
  });
});

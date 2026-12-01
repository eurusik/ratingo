import fc from 'fast-check';
import type { TrendingMedia } from '@/entities/media';
import type { AnticipatedShow, HomeItem, NewEpisode } from '@/shared/api';
import {
  buildHomeHero,
  anySectionLoads,
  isCatalogFilling,
  toAiredAt,
  toEpisodeRelease,
  toPremiereRail,
  toReleaseRail,
} from './home-feed';

const IMAGE = {
  thumb: 'https://img.test/w154/a.jpg',
  small: 'https://img.test/w342/a.jpg',
  medium: 'https://img.test/w780/a.jpg',
  large: 'https://img.test/w1280/a.jpg',
  original: 'https://img.test/original/a.jpg',
};

function homeItem(id: string, type: HomeItem['type'] = 'show'): HomeItem {
  return {
    id,
    mediaItemId: id,
    type,
    slug: id,
    title: `Title ${id}`,
    originalTitle: `Title ${id}`,
    overview: `About ${id}`,
    poster: IMAGE,
    backdrop: IMAGE,
    stats: { ratingoScore: 80, qualityScore: 80, liveWatchers: 120 },
    externalRatings: {},
    releaseDate: '2025-01-01',
    isNew: false,
    isClassic: false,
  } as unknown as HomeItem;
}

describe('buildHomeHero', () => {
  it('leads with the first title, with its overview and a wide backdrop, and picks the next three', () => {
    const hero = buildHomeHero(['a', 'b', 'c', 'd', 'e'].map((id) => homeItem(id)));

    expect(hero.lead).toMatchObject({
      mediaItemId: 'a',
      overview: 'About a',
      backdropUrl: IMAGE.medium,
      wideBackdropUrl: IMAGE.large,
    });
    expect(hero.picks.map((pick) => pick.mediaItemId)).toEqual(['b', 'c', 'd']);
    expect(hero.firstPickRank).toBe(2);
  });

  it('has nothing to lead with when the feed is empty', () => {
    expect(buildHomeHero([])).toEqual({ lead: undefined, picks: [], firstPickRank: 1 });
  });
});

describe('toReleaseRail', () => {
  const VERDICTS = ['good', 'mixed', undefined, 'bad'] as const;
  const release = fc.record({
    verdict: fc.constantFrom(...VERDICTS),
    imdbRating: fc.option(fc.double({ min: 1, max: 10, noNaN: true }), { nil: undefined }),
  });

  it('puts better verdicts first and keeps every title once', () => {
    fc.assert(
      fc.property(fc.array(release, { maxLength: 12 }), (specs) => {
        const items: TrendingMedia[] = specs.map((spec, index) => ({
          mediaItemId: String(index),
          type: 'movie',
          slug: String(index),
          title: String(index),
          providers: [],
          ...spec,
        }));
        const rail = toReleaseRail(items);
        const ranks = rail.map((media) => VERDICTS.indexOf(media.verdict));

        expect(ranks).toEqual([...ranks].sort((a, b) => a - b));
        expect(rail.map((media) => media.mediaItemId).sort()).toEqual(
          items.map((media) => media.mediaItemId).sort(),
        );
      }),
    );
  });

  it('lifts rated titles above unrated ones with the same verdict and drops the release badge', () => {
    const unrated: TrendingMedia = {
      mediaItemId: 'clay',
      type: 'movie',
      slug: 'clay',
      title: 'Clay',
      verdict: 'good',
      event: 'IN_THEATERS',
      providers: [],
    };
    const rated: TrendingMedia = { ...unrated, mediaItemId: 'digger', criticsPercent: 52 };

    const rail = toReleaseRail([unrated, rated]);

    expect(rail.map((media) => media.mediaItemId)).toEqual(['digger', 'clay']);
    expect(rail.every((media) => media.event === undefined)).toBe(true);
  });
});

describe('new episodes', () => {
  it('turns the API air time into an ISO time every browser parses', () => {
    expect(toAiredAt('2026-11-13 03:00:00')).toBe('2026-11-13T03:00:00Z');
    expect(toAiredAt('2026-11-13T03:00')).toBe('2026-11-13T03:00Z');
    expect(toAiredAt('2026-11-13 03:00:00+00')).toBe('2026-11-13T03:00:00+00:00');
    expect(toAiredAt('2026-11-13 03:00:00.000Z')).toBe('2026-11-13T03:00:00.000Z');
    expect(toAiredAt('2026-11-13T05:00:00+0200')).toBe('2026-11-13T05:00:00+02:00');
    expect(toAiredAt('2026-11-13')).toBe('2026-11-13');
  });

  it('builds a poster address from a TMDB path and keeps full addresses', () => {
    const episode = {
      mediaItemId: 'law',
      slug: 'law-and-order',
      title: 'Закон і порядок',
      posterPath: '/poster.jpg',
      seasonNumber: 26,
      episodeNumber: 6,
      episodeTitle: 'Do No Harm',
      airDate: '2026-11-13 03:00:00',
    } satisfies NewEpisode;

    expect(toEpisodeRelease(episode)).toEqual({
      mediaItemId: 'law',
      slug: 'law-and-order',
      showTitle: 'Закон і порядок',
      episodeTitle: 'Do No Harm',
      posterUrl: 'https://image.tmdb.org/t/p/w342/poster.jpg',
      season: 26,
      episode: 6,
      airedAt: '2026-11-13T03:00:00Z',
    });
    expect(toEpisodeRelease({ ...episode, posterPath: 'https://cdn.test/p.jpg' }).posterUrl).toBe(
      'https://cdn.test/p.jpg',
    );
    expect(toEpisodeRelease({ ...episode, posterPath: null }).posterUrl).toBeUndefined();
  });
});

describe('anySectionLoads', () => {
  const failed = { ok: false } as const;
  const loaded = { ok: true, data: [] } as const;
  const never = new Promise<typeof loaded>(() => undefined);

  it('answers as soon as one section loads, without waiting for the rest', async () => {
    await expect(
      anySectionLoads([Promise.resolve(failed), Promise.resolve(loaded), never]),
    ).resolves.toBe(true);
  });

  it('treats an empty feed as down', async () => {
    await expect(anySectionLoads([])).resolves.toBe(false);
  });

  it('reports the feed down only once every section failed', async () => {
    await expect(anySectionLoads([Promise.resolve(failed), Promise.resolve(failed)])).resolves.toBe(
      false,
    );
  });

  it('agrees with whether any section loaded, whatever the mix', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.boolean(), { minLength: 1 }), async (outcomes) => {
        const sections = outcomes.map((ok) => Promise.resolve(ok ? loaded : failed));
        expect(await anySectionLoads(sections)).toBe(outcomes.includes(true));
      }),
    );
  });
});

describe('toPremiereRail', () => {
  const show = (id: string): AnticipatedShow => ({
    mediaItemId: id,
    slug: id,
    title: id,
    poster: {
      thumb: `t/${id}`,
      small: `s/${id}`,
      medium: `m/${id}`,
      large: `l/${id}`,
      original: `o/${id}`,
    },
    premiereDate: '2026-12-25T00:00:00.000Z',
    listCount: 1000,
  });

  it('hides the rail when fewer than five shows qualify', () => {
    expect(toPremiereRail(['a', 'b', 'c', 'd'].map(show))).toEqual([]);
  });

  it('keeps the API order and uses the small poster', () => {
    const rail = toPremiereRail(['a', 'b', 'c', 'd', 'e'].map(show));

    expect(rail.map((premiere) => premiere.slug)).toEqual(['a', 'b', 'c', 'd', 'e']);
    expect(rail[0]).toEqual({
      mediaItemId: 'a',
      slug: 'a',
      title: 'a',
      posterUrl: 's/a',
      premiereDate: '2026-12-25T00:00:00.000Z',
      kind: 'newShow',
    });
  });
});

describe('isCatalogFilling', () => {
  const failed = Promise.resolve({ ok: false } as const);
  const sized = (size: number) => Promise.resolve({ ok: true, data: size } as const);

  it('is filling when every section loaded and none has anything to show', async () => {
    await expect(isCatalogFilling([sized(0), sized(0)])).resolves.toBe(true);
  });

  it('is not filling once any section has something to show', async () => {
    await expect(isCatalogFilling([sized(0), sized(3)])).resolves.toBe(false);
  });

  it('leaves a section that failed to its own error, without guessing the catalog is empty', async () => {
    await expect(isCatalogFilling([sized(0), failed, sized(0)])).resolves.toBe(false);
    await expect(isCatalogFilling([failed, failed])).resolves.toBe(false);
  });

  it('is not filling without sections', async () => {
    await expect(isCatalogFilling([])).resolves.toBe(false);
  });

  it('agrees with "every section loaded empty", whatever the mix', async () => {
    await fc.assert(
      fc.asyncProperty(fc.array(fc.option(fc.nat({ max: 20 }))), async (sizes) => {
        const sections = sizes.map((size) => (size === null ? failed : sized(size)));
        expect(await isCatalogFilling(sections)).toBe(
          sizes.length > 0 && sizes.every((size) => size === 0),
        );
      }),
    );
  });
});

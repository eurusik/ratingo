import { Logger } from '@nestjs/common';

import { NotFoundException } from '@/common/exceptions';
import { ErrorCode } from '@/common/enums/error-code.enum';
import { MediaType } from '@/common/enums/media-type.enum';
import type { AppException } from '@/common/exceptions';
import { FixField } from '@/modules/fixes/domain/constants/fix.constants';
import {
  DetachReason,
  OverrideState,
  RevisionOrigin,
} from '@/modules/fixes/domain/constants/override.constants';
import type { EpisodeDetailsUpdate } from '@/modules/ingestion/domain/models/episode-details.model';

import { at, FixesDatabase, sent, type SentEpisode } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const OURS_4 = 'Маркус їде до Копенгагена вчитися.';
const OURS_5 = 'Сідні шукає нових людей на кухню.';
const SUNDAE = sent(3, 'Sundae', { overview: 'Sydney eats.' });
const HONEYDEW = sent(4, 'Honeydew', { overview: 'Marcus challenges himself.' });
const POP = sent(5, 'Pop', { overview: 'Sydney hires.' });
const FISHES = sent(6, 'Fishes', { overview: 'A family dinner.' });
const SPECIAL = sent(4, 'Special', { overview: 'A special.' });

const moveTo = (episode: SentEpisode, number: number): SentEpisode => ({
  ...episode,
  number,
  day: `2026-01-0${number}`,
});

describeWithDatabase('source writes keep our texts on a migrated database', () => {
  let fixes: FixesDatabase;

  beforeAll(() => {
    Logger.overrideLogger(false);
    fixes = new FixesDatabase(DATABASE_URL as string);
  });

  afterEach(() => fixes.clean());

  afterAll(() => fixes.close());

  const publishFourAndFive = async (): Promise<void> => {
    await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
    await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_5, at(5));
  };

  const overviewsOf = async (numbers: number[]): Promise<(string | null)[]> => {
    const rows = await Promise.all(numbers.map((number) => fixes.episode(at(number))));
    return rows.map(({ overview }) => overview);
  };

  describe('a title', () => {
    it('keeps ours through a full sync and remembers what the source says now', async () => {
      await fixes.startShow({ 1: [SUNDAE] });
      await fixes.publish(FixField.MEDIA_TITLE, 'Ведмідь');
      await fixes.publish(FixField.MEDIA_OVERVIEW, 'Кухар повертається додому.');

      await fixes.sync({ 1: [SUNDAE] }, { title: 'The Bear', overview: 'New text' });

      await expect(fixes.title()).resolves.toEqual({
        title: 'Ведмідь',
        overview: 'Кухар повертається додому.',
      });
      await expect(fixes.override('Ведмідь')).resolves.toMatchObject({
        sourceValue: 'The Bear',
        state: OverrideState.ACTIVE,
        sourceChangedAt: null,
      });
      expect(fixes.drift).toEqual([]);
    });

    it('marks a new Ukrainian title of the source for a moderator', async () => {
      await fixes.startShow({ 1: [SUNDAE] });
      await fixes.publish(FixField.MEDIA_TITLE, 'Ведмідь');

      await fixes.sync({ 1: [SUNDAE] }, { title: 'Ведмедик' });

      const override = await fixes.override('Ведмідь');
      expect(override.sourceValue).toBe('Ведмедик');
      expect(override.sourceChangedAt).not.toBeNull();
    });

    it('keeps ours when a stub is written, also when its slug belongs to another title', async () => {
      await fixes.startShow({ 1: [SUNDAE] });
      const takenSlug = `source-show-${fixes.tmdbId}`;
      await fixes.startShow({ 1: [SUNDAE] });
      await fixes.publish(FixField.MEDIA_TITLE, 'Ведмідь');

      await fixes.stub('The Bear', `source-show-${fixes.tmdbId}`);
      await expect(fixes.title()).resolves.toMatchObject({ title: 'Ведмідь' });

      await fixes.stub('The Bear again', takenSlug);
      await expect(fixes.title()).resolves.toMatchObject({ title: 'Ведмідь' });
      await expect(fixes.override('Ведмідь')).resolves.toMatchObject({
        sourceValue: 'The Bear again',
      });
    });

    it('never replaces a known title with a placeholder', async () => {
      await fixes.startShow({ 1: [SUNDAE] });

      await fixes.stub(null, `source-show-${fixes.tmdbId}`);

      await expect(fixes.title()).resolves.toMatchObject({ title: 'Source show' });
    });

    it('writes an ordinary title as before', async () => {
      await fixes.startShow({ 1: [SUNDAE] });

      await fixes.sync({ 1: [{ ...SUNDAE, overview: 'Changed.' }] }, { title: 'Renamed' });

      await expect(fixes.title()).resolves.toMatchObject({ title: 'Renamed' });
      await expect(overviewsOf([3])).resolves.toEqual(['Changed.']);
      await expect(fixes.overrides()).resolves.toEqual([]);
    });
  });

  describe('the original and the English title', () => {
    const FROM_TMDB = { originalTitle: 'Shingeki', englishTitle: null };

    const saveEnglish = (englishTitle: string | null): Promise<void> => {
      const { mediaItemId, tmdbId } = fixes;
      const title = { mediaItemId, tmdbId, type: MediaType.SHOW };
      return fixes.englishTitles.saveEnglishTitle(title, englishTitle, new Date());
    };

    beforeEach(() => fixes.startShow({ 1: [SUNDAE] }, FROM_TMDB));

    it('stay ours through a full sync, an import stub and a title backfill', async () => {
      await fixes.publish(FixField.MEDIA_ORIGINAL_TITLE, '進撃の巨人');
      await fixes.publish(FixField.MEDIA_ENGLISH_TITLE, 'Attack on Titan');

      await fixes.sync({ 1: [SUNDAE] }, { originalTitle: 'Shingeki no', englishTitle: 'AoT' });
      await fixes.stub('Атака титанів', `source-show-${fixes.tmdbId}`);
      await saveEnglish('Attack');

      await expect(fixes.names()).resolves.toEqual({
        originalTitle: '進撃の巨人',
        englishTitle: 'Attack on Titan',
      });
      await expect(fixes.override('進撃の巨人')).resolves.toMatchObject({
        sourceValue: 'Shingeki no',
        sourceChangedAt: null,
      });
      await expect(fixes.override('Attack on Titan')).resolves.toMatchObject({
        sourceValue: 'Attack',
      });
      await expect(fixes.title()).resolves.toMatchObject({ title: 'Атака титанів' });
      expect(fixes.drift).toEqual([]);
    });

    it('return to an empty title when the source has none', async () => {
      await fixes.publish(FixField.MEDIA_ENGLISH_TITLE, 'Attack on Titan');
      await fixes.sync({ 1: [SUNDAE] }, FROM_TMDB);
      await saveEnglish(null);

      await fixes.publish(FixField.MEDIA_ENGLISH_TITLE, null);

      await expect(fixes.names()).resolves.toEqual(FROM_TMDB);
      await fixes.sync({ 1: [SUNDAE] }, { ...FROM_TMDB, englishTitle: 'AoT' });
      await expect(fixes.names()).resolves.toMatchObject({ englishTitle: 'AoT' });
    });

    it('change nothing else on the title when one of them is published', async () => {
      await fixes.publish(FixField.MEDIA_ORIGINAL_TITLE, '進撃の巨人');

      await expect(fixes.title()).resolves.toEqual({
        title: 'Source show',
        overview: 'Source overview',
      });
      await expect(fixes.names()).resolves.toEqual({
        originalTitle: '進撃の巨人',
        englishTitle: null,
      });
    });

    it('come back at night when something wrote past the guard', async () => {
      await fixes.publish(FixField.MEDIA_ORIGINAL_TITLE, '進撃の巨人');
      await fixes.renameAround('Shingeki no');

      await fixes.driftCheck.healAll();

      await expect(fixes.names()).resolves.toMatchObject({ originalTitle: '進撃の巨人' });
      await expect(fixes.override('進撃の巨人')).resolves.toMatchObject({
        sourceValue: 'Shingeki no',
      });
    });

    it.each([0, 1, 2, 3])('stay ours when the backfill runs at the same time, run %i', async () => {
      await Promise.all([
        saveEnglish('Attack'),
        fixes.publish(FixField.MEDIA_ORIGINAL_TITLE, '進撃の巨人'),
        fixes.sync({ 1: [SUNDAE] }, FROM_TMDB),
      ]);

      await expect(fixes.names()).resolves.toEqual({
        originalTitle: '進撃の巨人',
        englishTitle: 'Attack',
      });
    });

    it('leave the title of the source for searching only while ours is shown', async () => {
      const find = async () => [
        ...(await fixes.sourceValues.findOriginalTitles([fixes.mediaItemId])),
      ];
      await expect(find()).resolves.toEqual([]);

      await fixes.publish(FixField.MEDIA_ORIGINAL_TITLE, '進撃の巨人');
      await fixes.publish(FixField.MEDIA_ENGLISH_TITLE, 'Attack on Titan');
      await expect(find()).resolves.toEqual([[fixes.mediaItemId, 'Shingeki']]);

      await fixes.publish(FixField.MEDIA_ORIGINAL_TITLE, null);
      await expect(find()).resolves.toEqual([]);
      await expect(fixes.sourceValues.findOriginalTitles([])).resolves.toEqual(new Map());
    });
  });

  describe('an episode that stays', () => {
    it('keeps our overview and remembers the new English one', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));

      await fixes.sync({ 1: [SUNDAE, { ...HONEYDEW, overview: 'Marcus bakes.' }] });

      await expect(overviewsOf([3, 4])).resolves.toEqual(['Sydney eats.', OURS_4]);
      await expect(fixes.override(OURS_4)).resolves.toMatchObject({
        sourceValue: 'Marcus bakes.',
        sourceChangedAt: null,
        headSeq: 1,
      });
    });

    it('keeps the titles «1917» and «null» as texts', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      await fixes.publish(FixField.EPISODE_TITLE, '1917', at(3));
      await fixes.publish(FixField.EPISODE_TITLE, 'null', at(4));

      await fixes.sync({ 1: [SUNDAE, HONEYDEW] });

      await expect(fixes.episode(at(3))).resolves.toMatchObject({ title: '1917' });
      await expect(fixes.episode(at(4))).resolves.toMatchObject({ title: 'null' });
      await expect(fixes.override('null')).resolves.toMatchObject({ sourceValue: 'Honeydew' });
    });

    it('keeps ours when TMDB texts are filled in, and saves the other fields', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
      const id = await fixes.episodeId(at(4));
      const previous = {
        title: 'Honeydew',
        overview: OURS_4,
        airDate: new Date('2026-01-04T00:00:00Z'),
        runtime: null,
        stillPath: null,
        rating: null,
      };
      const next = {
        ...previous,
        title: 'Диня',
        overview: 'Опис із TMDB.',
        stillPath: '/still.jpg',
        airDate: new Date('2026-01-05T00:00:00Z'),
      };

      await expect(
        fixes.episodeDetails.updateEpisodeDetails([{ id, previous, next } as EpisodeDetailsUpdate]),
      ).resolves.toBe(1);

      await expect(fixes.episode(at(4))).resolves.toEqual({ title: 'Диня', overview: OURS_4 });
      const override = await fixes.override(OURS_4);
      expect(override.sourceValue).toBe('Опис із TMDB.');
      expect(override.sourceChangedAt).not.toBeNull();
    });

    it('does not take a background update that was read before the text was published', async () => {
      await fixes.startShow({ 1: [HONEYDEW] });
      const id = await fixes.episodeId(at(4));
      const previous = {
        title: 'Honeydew',
        overview: 'Marcus challenges himself.',
        airDate: new Date('2026-01-04T00:00:00Z'),
        runtime: null,
        stillPath: null,
        rating: null,
      };
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));

      await expect(
        fixes.episodeDetails.updateEpisodeDetails([
          { id, previous, next: { ...previous, overview: 'Опис із TMDB.' } },
        ]),
      ).resolves.toBe(0);

      await expect(overviewsOf([4])).resolves.toEqual([OURS_4]);
      await expect(fixes.override(OURS_4)).resolves.toMatchObject({
        sourceValue: 'Marcus challenges himself.',
      });
    });

    it('does not save our title as the original one', async () => {
      await fixes.startShow({ 1: [sent(3, null, { title: 'Sundae' })] });
      await fixes.publish(FixField.EPISODE_TITLE, 'Sunday special', at(3));

      await fixes.originalTitles.copyUntranslatedTvMazeTitles();
      await fixes.sync({ 1: [sent(3, null, { title: 'Sundae' })] });

      await expect(fixes.originalTitleOf(at(3))).resolves.toBeNull();
    });
  });

  describe('episodes that get other numbers', () => {
    it('moves ours after an insert, without leftovers on the old numbers', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW, POP, FISHES] });
      await publishFourAndFive();
      const { id } = await fixes.override(OURS_4);

      await fixes.sync({
        1: [SUNDAE, SPECIAL, moveTo(HONEYDEW, 5), moveTo(POP, 6), moveTo(FISHES, 7)],
      });

      await expect(overviewsOf([3, 4, 5, 6, 7])).resolves.toEqual([
        'Sydney eats.',
        'A special.',
        OURS_4,
        OURS_5,
        'A family dinner.',
      ]);
      await expect(fixes.override(OURS_4)).resolves.toMatchObject({
        id,
        episodeNumber: 5,
        sourceValue: 'Marcus challenges himself.',
      });
      await expect(fixes.override(OURS_5)).resolves.toMatchObject({
        episodeNumber: 6,
        sourceValue: 'Sydney hires.',
      });
      const history = await fixes.revisions(id);
      expect(history.map(({ seq, origin, episodeNumber }) => [seq, origin, episodeNumber])).toEqual(
        [
          [1, RevisionOrigin.DIRECT, 4],
          [2, RevisionOrigin.RELOCATE, 5],
        ],
      );
      expect(fixes.resyncs).toEqual([]);
    });

    it('frees the old number when the source text there is kept as Ukrainian', async () => {
      const ukrainian = { ...HONEYDEW, overview: 'Маркус кидає собі виклик.' };
      await fixes.startShow({ 1: [SUNDAE, ukrainian, POP] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));

      const shifted = { 1: [SUNDAE, SPECIAL, moveTo(ukrainian, 5), moveTo(POP, 6)] };
      await fixes.sync(shifted);

      await expect(overviewsOf([4, 5])).resolves.toEqual([null, OURS_4]);
      expect(fixes.resyncs).toEqual([expect.objectContaining({ tmdbId: fixes.tmdbId })]);

      await fixes.sync(shifted);

      await expect(overviewsOf([4, 5])).resolves.toEqual(['A special.', OURS_4]);
      expect(fixes.resyncs).toHaveLength(1);
    });

    it('moves ours when TBA takes the number', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW, POP] });
      await publishFourAndFive();

      await fixes.sync({
        1: [SUNDAE, sent(4, 'TBA', { overview: null }), moveTo(HONEYDEW, 5), moveTo(POP, 6)],
      });

      const [tba, ...ours] = await overviewsOf([4, 5, 6]);
      expect(ours).toEqual([OURS_4, OURS_5]);
      expect([OURS_4, OURS_5]).not.toContain(tba);
    });

    it('swaps ours when titles change places and days stay on numbers', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW, POP] });
      await publishFourAndFive();

      await fixes.sync({
        1: [
          SUNDAE,
          { ...POP, number: 4, day: HONEYDEW.day },
          { ...HONEYDEW, number: 5, day: POP.day },
        ],
      });

      await expect(overviewsOf([4, 5])).resolves.toEqual([OURS_5, OURS_4]);
      const states = (await fixes.overrides()).map(({ state }) => state);
      expect(states).toEqual([OverrideState.ACTIVE, OverrideState.ACTIVE]);
    });

    it('follows an episode to another season and leaves nothing on the watched ghost', async () => {
      await fixes.startShow({ 1: [SUNDAE], 2: [HONEYDEW, POP] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4, 2));
      await fixes.watch(at(4, 2));

      await fixes.sync({ 1: [SUNDAE, HONEYDEW, POP] });

      await expect(overviewsOf([4])).resolves.toEqual([OURS_4]);
      await expect(fixes.episode(at(4, 2))).resolves.toMatchObject({
        overview: 'Marcus challenges himself.',
      });
    });

    it('follows an episode whose watched row moves to another season with it', async () => {
      await fixes.startShow({ 1: [SUNDAE], 2: [HONEYDEW, POP] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4, 2));
      await fixes.watch(at(4, 2));
      const watchedId = await fixes.episodeId(at(4, 2));

      await fixes.sync({ 1: [SUNDAE], 2: [SPECIAL], 3: [HONEYDEW, POP] }, {}, [
        {
          from: { seasonNumber: 2, number: 4 },
          to: { seasonNumber: 3, number: 4 },
          airDate: new Date(`${HONEYDEW.day}T00:00:00Z`),
        },
      ]);

      await expect(fixes.episodeId(at(4, 3))).resolves.toBe(watchedId);
      await expect(fixes.episode(at(4, 3))).resolves.toMatchObject({ overview: OURS_4 });
      await expect(fixes.episode(at(4, 2))).resolves.toMatchObject({ overview: 'A special.' });
      await expect(fixes.override(OURS_4)).resolves.toMatchObject({
        state: OverrideState.ACTIVE,
        seasonNumber: 3,
        sourceValue: 'Marcus challenges himself.',
      });
    });

    it('moves an episode title and leaves the source title behind', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW, POP] });
      await fixes.publish(FixField.EPISODE_TITLE, 'Диня', at(4));

      await fixes.sync({ 1: [SUNDAE, SPECIAL, moveTo(HONEYDEW, 5), moveTo(POP, 6)] });

      const rows = await Promise.all([4, 5, 6].map((number) => fixes.episode(at(number))));
      expect(rows.map(({ title }) => title)).toEqual(['Special', 'Диня', 'Pop']);
    });

    it('recognises an untitled episode by the day although we keep the exact air time', async () => {
      const untitled = (number: number, day: string): SentEpisode => sent(number, null, { day });
      await fixes.startShow({ 1: [untitled(1, '2026-01-01'), untitled(2, '2026-01-08')] });
      await fixes.setAirInstant(at(2), new Date('2026-01-09T02:00:00Z'));
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(2));

      await fixes.sync({
        1: [untitled(1, '2026-01-01'), untitled(2, '2026-01-08'), untitled(3, '2026-01-15')],
      });

      await expect(overviewsOf([2])).resolves.toEqual([OURS_4]);
    });

    it('moves hundreds of texts in one sync', async () => {
      const long = (shift: number): SentEpisode[] =>
        Array.from({ length: 620 }, (_, index) =>
          sent(index + 1 + shift, `Chapter of ${index}`, { overview: `Text ${index}`, day: null }),
        );
      await fixes.startShow({ 1: long(0) });
      await fixes.fillOverrides((number) => `Наш опис ${number}`);

      await fixes.sync({ 1: [sent(1, 'Prologue', { overview: 'Start.', day: null }), ...long(1)] });

      await expect(overviewsOf([1, 2, 620, 621])).resolves.toEqual([
        'Start.',
        'Наш опис 1',
        'Наш опис 619',
        'Наш опис 620',
      ]);
      const states = new Set((await fixes.overrides()).map(({ state }) => state));
      expect([...states]).toEqual([OverrideState.ACTIVE]);
    });

    it('moves nothing from seasons the source did not send', async () => {
      await fixes.startShow({ 1: [SUNDAE], 2: [HONEYDEW, POP] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4, 2));

      await fixes.sync(
        { 1: [SUNDAE] },
        {
          details: {
            totalSeasons: 2,
            seasons: [{ number: 1, episodes: [{ number: 3, title: 'Sundae' }] }],
          },
        },
      );

      await expect(fixes.episode(at(4, 2))).resolves.toMatchObject({ overview: OURS_4 });
      await expect(fixes.override(OURS_4)).resolves.toMatchObject({ headSeq: 1 });
    });
  });

  describe('an episode that goes away', () => {
    it('hides ours and brings it back with the episode', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));

      await fixes.sync({ 1: [SUNDAE] });

      await expect(fixes.override(OURS_4)).resolves.toMatchObject({
        state: OverrideState.DETACHED,
        detachedReason: DetachReason.TARGET_GONE,
      });

      await fixes.sync({ 1: [SUNDAE] });
      await fixes.sync({ 1: [SUNDAE, HONEYDEW] });

      await expect(overviewsOf([4])).resolves.toEqual([OURS_4]);
      const override = await fixes.override(OURS_4);
      expect(override).toMatchObject({
        state: OverrideState.ACTIVE,
        detachedAt: null,
        detachedReason: null,
        sourceValue: 'Marcus challenges himself.',
      });
      const origins = (await fixes.revisions(override.id)).map(({ origin }) => origin);
      expect(origins).toEqual([
        RevisionOrigin.DIRECT,
        RevisionOrigin.DETACH,
        RevisionOrigin.REATTACH,
      ]);
    });

    it('takes ours off a row that only a watched mark keeps', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
      await fixes.watch(at(4));

      await fixes.sync({ 1: [SUNDAE] });

      await expect(overviewsOf([4])).resolves.toEqual(['Marcus challenges himself.']);
    });

    it('hides ours when nothing says which episode it is', async () => {
      const untitled = (number: number): SentEpisode => sent(number, null, { day: '2026-01-01' });
      await fixes.startShow({ 1: [untitled(1), untitled(2)] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(2));

      await fixes.sync({ 1: [untitled(1), untitled(2), untitled(3)] });

      await expect(fixes.override(OURS_4)).resolves.toMatchObject({
        state: OverrideState.DETACHED,
        detachedReason: DetachReason.ANCHOR_SUSPECT,
      });
      await expect(overviewsOf([1, 2, 3])).resolves.toEqual([null, null, null]);
    });

    it('keeps one of two texts that want the same episode', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
      await fixes.sync({ 1: [SUNDAE] });
      await fixes.sync({ 1: [SUNDAE, sent(4, null, { overview: null })] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_5, at(4));

      await fixes.sync({ 1: [SUNDAE, HONEYDEW] });

      await expect(overviewsOf([4])).resolves.toEqual([OURS_5]);
      await expect(fixes.override(OURS_4)).resolves.toMatchObject({
        state: OverrideState.DETACHED,
      });
    });
  });

  describe('publishing', () => {
    it('changes nothing when the same text is sent again', async () => {
      await fixes.startShow({ 1: [HONEYDEW] });
      const first = await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));

      await expect(
        fixes.publish(FixField.EPISODE_OVERVIEW, ` ${OURS_4} `, at(4)),
      ).resolves.toBeNull();
      await expect(fixes.revisions(first?.overrideId ?? '')).resolves.toHaveLength(1);
    });

    it('keeps the order of changes and what each one replaced', async () => {
      await fixes.startShow({ 1: [HONEYDEW] });
      const first = await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_5, at(4));
      await fixes.publish(FixField.EPISODE_OVERVIEW, null, at(4));

      const history = await fixes.revisions(first?.overrideId ?? '');
      expect(
        history.map(({ valueBefore, beforeOrigin, valueAfter, actorId }) => [
          valueBefore,
          beforeOrigin,
          valueAfter,
          actorId === fixes.userId,
        ]),
      ).toEqual([
        ['Marcus challenges himself.', 'source', OURS_4, true],
        [OURS_4, 'override', OURS_5, true],
        [OURS_5, 'override', null, true],
      ]);
      await expect(overviewsOf([4])).resolves.toEqual(['Marcus challenges himself.']);
    });

    it.each([
      [
        'an episode that is not there',
        () => fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(9)),
      ],
      [
        'a deleted title',
        async () => {
          await fixes.softDelete();
          await fixes.publish(FixField.MEDIA_TITLE, 'Ведмідь');
        },
      ],
    ])('refuses %s', async (_, publish) => {
      await fixes.startShow({ 1: [HONEYDEW] });

      await expect(publish()).rejects.toBeInstanceOf(NotFoundException);
      await expect(fixes.overrides()).resolves.toEqual([]);
    });

    it('does not replace a text that belongs to another episode', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW, POP] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
      const shifted = { 1: [SUNDAE, SPECIAL, moveTo(HONEYDEW, 5), moveTo(POP, 6)] };
      fixes.config.keepsOurTexts = false;
      await fixes.sync(shifted);
      fixes.config.keepsOurTexts = true;

      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_5, at(4));
      await fixes.sync(shifted);

      await expect(overviewsOf([4, 5])).resolves.toEqual([OURS_5, OURS_4]);
    });
  });

  describe('returning to the source', () => {
    it('shows the latest text of the source and lets it change', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
      await fixes.sync({ 1: [SUNDAE, { ...HONEYDEW, overview: 'Marcus bakes.' }] });

      await fixes.publish(FixField.EPISODE_OVERVIEW, null, at(4));
      await expect(overviewsOf([4])).resolves.toEqual(['Marcus bakes.']);

      await fixes.sync({ 1: [SUNDAE, { ...HONEYDEW, overview: 'Marcus rests.' }] });
      await expect(overviewsOf([4])).resolves.toEqual(['Marcus rests.']);
    });
  });

  describe('pending fixes', () => {
    it('move with their episode and are flagged while it is gone', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW, POP] });
      const moving = await fixes.propose(FixField.EPISODE_TITLE, 'Диня', at(4));

      await fixes.sync({ 1: [SUNDAE, SPECIAL, moveTo(HONEYDEW, 5), moveTo(POP, 6)] });

      await expect(fixes.fix(moving)).resolves.toMatchObject({ episodeNumber: 5, flags: [] });

      await fixes.sync({ 1: [SUNDAE, SPECIAL] });
      await expect(fixes.fix(moving)).resolves.toMatchObject({
        episodeNumber: 5,
        flags: ['target_gone'],
      });

      await fixes.sync({ 1: [SUNDAE, HONEYDEW] });
      await expect(fixes.fix(moving)).resolves.toMatchObject({ episodeNumber: 4, flags: [] });
    });

    it('do not break a sync when one request holds fixes of two swapped episodes', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW, POP] });
      const clientKey = '00000000-0000-4000-8000-000000000001';
      const four = await fixes.propose(FixField.EPISODE_TITLE, 'Диня', at(4), clientKey);
      const five = await fixes.propose(FixField.EPISODE_TITLE, 'Попкорн', at(5), clientKey);

      await fixes.sync({ 1: [SUNDAE, moveTo(POP, 4), moveTo(HONEYDEW, 5)] });

      await expect(fixes.fix(four)).resolves.toMatchObject({ episodeNumber: 5 });
      await expect(fixes.fix(five)).resolves.toMatchObject({ episodeNumber: 4 });
    });
  });

  describe('when something writes past the guard', () => {
    it('puts ours back at night, takes the new source text and counts it', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
      await fixes.writeAround(at(4), 'Опис повз захист.');

      await fixes.driftCheck.healAll();

      await expect(overviewsOf([4])).resolves.toEqual([OURS_4]);
      const override = await fixes.override(OURS_4);
      expect(override.sourceValue).toBe('Опис повз захист.');
      expect(override.sourceChangedAt).not.toBeNull();
      expect(fixes.drift).toEqual([1]);

      await fixes.driftCheck.healAll();
      expect(fixes.drift).toEqual([1]);
    });

    it('finds the right episode after the guard was off during a shift', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW, POP] });
      await fixes.publish(FixField.EPISODE_OVERVIEW, OURS_4, at(4));
      const shifted = { 1: [SUNDAE, SPECIAL, moveTo(HONEYDEW, 5), moveTo(POP, 6)] };

      fixes.config.keepsOurTexts = false;
      await fixes.sync(shifted);
      await fixes.driftCheck.healAll();
      fixes.config.keepsOurTexts = true;
      await fixes.driftCheck.healAll();
      await fixes.sync(shifted);
      await fixes.sync(shifted);

      await expect(overviewsOf([4, 5, 6])).resolves.toEqual([
        'A special.',
        OURS_4,
        'Sydney hires.',
      ]);
    });
  });

  describe('publishing and a sync at the same time', () => {
    const publishAgainOnConflict = async (value: string): Promise<void> => {
      const publish = () => fixes.publish(FixField.EPISODE_OVERVIEW, value, at(4));
      await publish().catch((error: AppException) => {
        expect(error.code).toBe(ErrorCode.VALUE_CHANGED);
        return publish();
      });
    };

    it.each([0, 1, 2, 3, 4, 5])('end with ours on the page, run %i', async () => {
      await fixes.startShow({ 1: [SUNDAE, HONEYDEW] });
      const changed = { 1: [SUNDAE, { ...HONEYDEW, overview: 'Marcus bakes.' }] };

      await Promise.all([fixes.sync(changed), publishAgainOnConflict(OURS_4), fixes.sync(changed)]);

      await expect(overviewsOf([4])).resolves.toEqual([OURS_4]);
      await expect(fixes.override(OURS_4)).resolves.toMatchObject({
        sourceValue: 'Marcus bakes.',
      });
    });

    it('waits for the same lock as the first import of a title', async () => {
      await fixes.startShow({ 1: [SUNDAE] });
      const order: string[] = [];
      let release: () => void = () => undefined;
      const held = new Promise<void>((resolve) => (release = resolve));
      const started = new Promise<void>((resolve) => {
        void fixes.sourceWrites
          .writeTitle({ type: 'show' as never, tmdbId: fixes.tmdbId, seasons: null }, async () => {
            resolve();
            await held;
            order.push('write');
          })
          .catch(() => undefined);
      });
      await started;

      const publishing = fixes
        .publish(FixField.MEDIA_TITLE, 'Ведмідь')
        .then(() => order.push('publish'));
      await new Promise((resolve) => setTimeout(resolve, 100));
      release();
      await publishing;

      expect(order).toEqual(['write', 'publish']);
    });
  });
});

import { randomUUID } from 'node:crypto';

import { Logger } from '@nestjs/common';

import { ErrorCode } from '@/common/enums/error-code.enum';
import { FixField, type FixFieldType } from '@/modules/fixes/domain/constants/fix.constants';

import { FixesDatabase, sent } from './_harness';

const DATABASE_URL = process.env.REVIEWS_DATABASE_URL;
const describeWithDatabase = DATABASE_URL ? describe : describe.skip;

const {
  MEDIA_RELEASE_DATE: PREMIERE,
  MEDIA_THEATRICAL_RELEASE_DATE: IN_THEATERS,
  MEDIA_DIGITAL_RELEASE_DATE: ONLINE,
  MEDIA_RUNTIME: RUNTIME,
  MEDIA_AGE_RATING: AGE,
  MEDIA_TAGLINE: TAGLINE,
} = FixField;
const day = (text: string) => new Date(`${text}T00:00:00Z`);
const FROM_TMDB = {
  releaseDate: day('2024-03-01'),
  tagline: 'Слоган джерела',
  ageRating: '12+' as const,
  usCertification: 'PG-13',
  details: { runtime: 120, theatricalReleaseDate: day('2024-03-07') },
};

describeWithDatabase('days, runtime, age and tagline on a migrated database', () => {
  let fixes: FixesDatabase;

  beforeAll(() => {
    Logger.overrideLogger(false);
    fixes = new FixesDatabase(DATABASE_URL as string);
  });

  beforeEach(() => fixes.startMovie(FROM_TMDB));

  afterEach(() => fixes.clean());

  afterAll(() => fixes.close());

  const place = () => ({ mediaItemId: fixes.mediaItemId, address: null });

  const describeFacts = async () => {
    const { facts } = await fixes.directFixes.describe(place());
    return Object.fromEntries(
      facts.map(({ field, text, sourceText, isOurs }) => [field, { text, sourceText, isOurs }]),
    );
  };

  const send = (changes: { field: FixFieldType; seen: string | null; value: string | null }[]) =>
    fixes.directFixes.publish({
      place: place(),
      anchor: null,
      changes,
      clientKey: randomUUID(),
      actorId: fixes.userId,
    });

  it('offers what the source says, with the US certification as a hint', async () => {
    const { usCertification, texts } = await fixes.directFixes.describe(place());
    expect(usCertification).toBe('PG-13');
    expect(texts.find(({ field }) => field === TAGLINE)?.text).toBe('Слоган джерела');
    await expect(describeFacts()).resolves.toEqual({
      [PREMIERE]: { text: '2024-03-01', sourceText: '2024-03-01', isOurs: false },
      [IN_THEATERS]: { text: '2024-03-07', sourceText: '2024-03-07', isOurs: false },
      [ONLINE]: { text: null, sourceText: null, isOurs: false },
      [RUNTIME]: { text: '120', sourceText: '120', isOurs: false },
      [AGE]: { text: '12+', sourceText: '12+', isOurs: false },
    });
  });

  it('publishes one form at once and keeps what the source said', async () => {
    const { updatedAt } = await fixes.storedFacts();
    const saved = await send([
      { field: PREMIERE, seen: '2024-03-01', value: '2024-02-15' },
      { field: IN_THEATERS, seen: '2024-03-07', value: '2024-03-14' },
      { field: ONLINE, seen: null, value: '2024-05-21' },
      { field: RUNTIME, seen: '120', value: '0166' },
      { field: AGE, seen: '12+', value: '16+' },
      { field: TAGLINE, seen: 'Слоган джерела', value: 'Наш слоган' },
    ]);

    expect(saved).toHaveLength(6);
    const stored = await fixes.storedFacts();
    expect(stored).toMatchObject({
      releaseDate: day('2024-02-15'),
      releaseDateYearOnly: false,
      theatricalReleaseDate: day('2024-03-14'),
      digitalReleaseDate: day('2024-05-21'),
      runtime: 166,
      ageRating: '16+',
      tagline: 'Наш слоган',
    });
    expect(stored.updatedAt?.getTime()).toBeGreaterThan(updatedAt?.getTime() ?? 0);
    await expect(describeFacts()).resolves.toMatchObject({
      [RUNTIME]: { text: '166', sourceText: '120', isOurs: true },
      [ONLINE]: { text: '2024-05-21', sourceText: null, isOurs: true },
    });
  });

  it('keeps ours through a sync, and gives back the newest source value', async () => {
    await fixes.publish(PREMIERE, '2019');
    await fixes.publish(RUNTIME, '166');
    await fixes.publish(AGE, '18+');

    await fixes.syncMovie({
      ...FROM_TMDB,
      releaseDate: day('2024-04-02'),
      ageRating: '16+',
      details: { runtime: 125, theatricalReleaseDate: day('2024-03-08') },
    });

    await expect(fixes.storedFacts()).resolves.toMatchObject({
      releaseDate: day('2019-01-01'),
      releaseDateYearOnly: true,
      runtime: 166,
      ageRating: '18+',
      theatricalReleaseDate: day('2024-03-08'),
    });
    await expect(describeFacts()).resolves.toMatchObject({
      [PREMIERE]: { text: '2019', sourceText: '2024-04-02', isOurs: true },
      [RUNTIME]: { text: '166', sourceText: '125', isOurs: true },
      [AGE]: { text: '18+', sourceText: '16+', isOurs: true },
    });

    for (const field of [PREMIERE, RUNTIME, AGE]) await fixes.publish(field, null);
    await expect(fixes.storedFacts()).resolves.toMatchObject({
      releaseDate: day('2024-04-02'),
      releaseDateYearOnly: false,
      runtime: 125,
      ageRating: '16+',
    });
  });

  it('keeps ours when the source loses its value', async () => {
    await fixes.publish(RUNTIME, '166');
    await fixes.syncMovie({ ...FROM_TMDB, releaseDate: null, details: {} });
    await expect(describeFacts()).resolves.toMatchObject({
      [PREMIERE]: { text: null, isOurs: false },
      [RUNTIME]: { text: '166', sourceText: '120', isOurs: true },
    });
  });

  it('reverts a year alone to the exact day before it', async () => {
    const saved = await fixes.publish(PREMIERE, '2019');
    await fixes.revisionLog.revert({
      revisionId: saved?.revisionId ?? '',
      expectedHeadSeq: 1,
      reason: { code: null, note: null },
      actorId: fixes.userId,
    });
    await expect(fixes.storedFacts()).resolves.toMatchObject({
      releaseDate: day('2024-03-01'),
      releaseDateYearOnly: false,
    });
    const { revisions } = await fixes.revisionLog.list({
      mediaItemId: fixes.mediaItemId,
      onlyReverted: false,
      search: null,
      afterId: null,
      limit: 10,
    });
    expect(revisions.map(({ textBefore, textAfter }) => [textBefore, textAfter])).toEqual([
      ['2019', '2024-03-01'],
      ['2024-03-01', '2019'],
    ]);
  });

  it('puts ours back in the nightly check when something wrote past it', async () => {
    await fixes.publish(RUNTIME, '166');
    await fixes.writeRuntimeAround(90);
    await fixes.driftCheck.healAll();
    await expect(describeFacts()).resolves.toMatchObject({
      [RUNTIME]: { text: '166', sourceText: '90', isOurs: true },
    });
  });

  it('saves nothing of a form when one of its values was changed meanwhile', async () => {
    await expect(
      send([
        { field: AGE, seen: '12+', value: '16+' },
        { field: RUNTIME, seen: '90', value: '166' },
      ]),
    ).rejects.toMatchObject({ code: ErrorCode.VALUE_CHANGED });
    await expect(fixes.storedFacts()).resolves.toMatchObject({ ageRating: '12+', runtime: 120 });
  });

  it('takes a runtime of zero for none', async () => {
    await fixes.writeRuntimeAround(0);
    await expect(describeFacts()).resolves.toMatchObject({ [RUNTIME]: { text: null } });
    await fixes.publish(RUNTIME, '100');
    await expect(fixes.storedFacts()).resolves.toMatchObject({ runtime: 100 });
  });

  it('has no cinema days and no runtime for a show', async () => {
    await fixes.clean();
    await fixes.startShow({ 1: [sent(1, 'Pilot')] }, { releaseDate: day('2022-06-23') });
    await expect(describeFacts()).resolves.toEqual({
      [PREMIERE]: { text: '2022-06-23', sourceText: '2022-06-23', isOurs: false },
      [AGE]: { text: null, sourceText: null, isOurs: false },
    });
    await expect(send([{ field: RUNTIME, seen: null, value: '50' }])).rejects.toMatchObject({
      details: { field: RUNTIME, problem: 'wrong_place' },
    });
    const { facts } = await fixes.directFixes.describe({
      mediaItemId: fixes.mediaItemId,
      address: { seasonNumber: 1, episodeNumber: 1 },
    });
    expect(facts).toEqual([]);
  });
});

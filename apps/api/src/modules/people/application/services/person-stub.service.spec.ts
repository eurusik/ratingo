import { type Credits } from '@/modules/shared/contracts';

import { PERSON_STUB_BACKFILL_BATCH_SIZE } from '@/modules/people/domain/constants/person-sync.constants';

import { PersonStubService } from './person-stub.service';

const creditsWith = (...tmdbIds: number[]): Credits => ({
  cast: tmdbIds.map((tmdbId) => ({
    tmdbId,
    name: `Actor ${tmdbId}`,
    character: 'Role',
    profilePath: null,
    order: 0,
  })),
  crew: [],
});

describe('PersonStubService', () => {
  const build = (titleCredits: Record<string, jest.Mock>) => {
    const people = { upsertStubs: jest.fn().mockResolvedValue(undefined) };
    return { people, service: new PersonStubService(titleCredits as never, people as never) };
  };

  it('upserts the short credits of a title that has no full credit rows yet', async () => {
    const { people, service } = build({
      findByMediaItemId: jest.fn().mockResolvedValue(creditsWith(2, 1)),
      findFullCreditPeople: jest.fn().mockResolvedValue([]),
    });

    await service.upsertShortCreditPeopleWithoutRows('media-1');

    expect(people.upsertStubs).toHaveBeenCalledWith([
      { tmdbId: 1, name: 'Actor 1', profilePath: null },
      { tmdbId: 2, name: 'Actor 2', profilePath: null },
    ]);
  });

  it('stubs only the short-credit people the full credit rows of the title do not hold', async () => {
    const { people, service } = build({
      findByMediaItemId: jest.fn().mockResolvedValue(creditsWith(1, 4)),
      findFullCreditPeople: jest
        .fn()
        .mockResolvedValue([{ tmdbId: 1, name: 'Actor 1', profilePath: '/a.jpg' }]),
    });

    await service.upsertShortCreditPeopleWithoutRows('media-1');

    expect(people.upsertStubs).toHaveBeenCalledWith([
      { tmdbId: 4, name: 'Actor 4', profilePath: null },
    ]);
  });

  it('writes no stubs when the full credit rows hold everyone', async () => {
    const { people, service } = build({
      findByMediaItemId: jest.fn().mockResolvedValue(creditsWith(3)),
      findFullCreditPeople: jest
        .fn()
        .mockResolvedValue([{ tmdbId: 3, name: 'Guest 3', profilePath: '/g.jpg' }]),
    });

    await service.upsertShortCreditPeopleWithoutRows('media-1');

    expect(people.upsertStubs).not.toHaveBeenCalled();
  });

  it('writes nothing for a title without credits', async () => {
    const { people, service } = build({
      findByMediaItemId: jest.fn().mockResolvedValue(null),
      findFullCreditPeople: jest.fn().mockResolvedValue([]),
    });

    await service.upsertShortCreditPeopleWithoutRows('media-1');

    expect(people.upsertStubs).not.toHaveBeenCalled();
  });

  it('backfills stubs page by page in id order until a short page', async () => {
    const fullPage = Array.from({ length: PERSON_STUB_BACKFILL_BATCH_SIZE }, (_, index) => ({
      mediaItemId: `media-${String(index).padStart(4, '0')}`,
      credits: creditsWith(index + 1),
    }));
    const findPage = jest
      .fn()
      .mockResolvedValueOnce(fullPage)
      .mockResolvedValueOnce([{ mediaItemId: 'media-9999', credits: null }]);
    const { people, service } = build({ findPage });

    const result = await service.backfillFromCatalog();

    expect(result).toEqual({
      titles: PERSON_STUB_BACKFILL_BATCH_SIZE + 1,
      stubs: expect.any(Number),
    });
    expect(result.stubs).toBeGreaterThan(0);
    expect(findPage).toHaveBeenNthCalledWith(1, {
      afterMediaItemId: null,
      limit: PERSON_STUB_BACKFILL_BATCH_SIZE,
    });
    expect(findPage).toHaveBeenNthCalledWith(2, {
      afterMediaItemId: fullPage.at(-1)?.mediaItemId,
      limit: PERSON_STUB_BACKFILL_BATCH_SIZE,
    });
    expect(people.upsertStubs).toHaveBeenCalledTimes(1);
  });
});

import { Logger } from '@nestjs/common';

import { DatabaseException } from '@/common/exceptions/database.exception';

import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';
import { PERSON_CREDITS_SORT } from '@/modules/people/domain/constants/person-page.constants';

import { DrizzlePersonReadRepository } from './drizzle-person-read.repository';

const filter = {
  group: CREDIT_GROUP.ACTING,
  upcoming: false,
  sort: PERSON_CREDITS_SORT.NEWEST,
  limit: 24,
  offset: 0,
};

describe('DrizzlePersonReadRepository', () => {
  const setup = () => {
    const profile = { execute: jest.fn() };
    const groups = { execute: jest.fn() };
    const credits = { execute: jest.fn() };
    const highlights = { comingUp: jest.fn(), knownFor: jest.fn() };
    const repository = new DrizzlePersonReadRepository(
      profile as never,
      groups as never,
      credits as never,
      highlights as never,
    );
    return { repository, profile, groups, credits, highlights };
  };

  it('delegates every read to its query', async () => {
    const { repository, profile, groups, credits, highlights } = setup();
    profile.execute.mockResolvedValue('person');
    groups.execute.mockResolvedValue('groups');
    credits.execute.mockResolvedValue('slice');
    highlights.comingUp.mockResolvedValue('coming');
    highlights.knownFor.mockResolvedValue('known');

    expect(await repository.findByTmdbId(1)).toBe('person');
    expect(await repository.listGroupSummaries('p', 'd')).toBe('groups');
    expect(await repository.listCredits('p', filter, 'd')).toBe('slice');
    expect(await repository.listComingUp('p', 'd')).toBe('coming');
    expect(await repository.listKnownFor('p', 'd')).toBe('known');
    expect(credits.execute).toHaveBeenCalledWith('p', filter, 'd');
  });

  it('wraps database failures in DatabaseException', async () => {
    jest.spyOn(Logger.prototype, 'error').mockImplementation();
    const { repository, credits } = setup();
    credits.execute.mockRejectedValue(new Error('connection lost'));

    await expect(repository.listCredits('p', filter, 'd')).rejects.toBeInstanceOf(
      DatabaseException,
    );
  });
});

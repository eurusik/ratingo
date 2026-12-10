import { CREDIT_GROUP } from '@/modules/people/domain/constants/credit-group';

import { toPersonFollowDto } from './me-people.mapper';

describe('toPersonFollowDto', () => {
  const followedAt = new Date('2026-12-01T10:00:00.000Z');

  it('writes the follow date as an ISO string', () => {
    expect(
      toPersonFollowDto({ tmdbId: 6193, notifyGroups: [CREDIT_GROUP.ACTING], followedAt }),
    ).toEqual({
      tmdbId: 6193,
      followedAt: '2026-12-01T10:00:00.000Z',
      notifyGroups: ['acting'],
    });
  });

  it('keeps null roles for a follow with all roles', () => {
    expect(
      toPersonFollowDto({ tmdbId: 6193, notifyGroups: null, followedAt }).notifyGroups,
    ).toBeNull();
  });
});

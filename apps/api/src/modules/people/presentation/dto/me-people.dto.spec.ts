import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';

import { FollowPersonRequestDto } from './me-people.dto';
import { PersonParamsDto } from './person-params.dto';

async function errorsOf<T extends object>(cls: new () => T, plain: object) {
  return validate(plainToInstance(cls, plain), { whitelist: true, forbidNonWhitelisted: true });
}

describe('FollowPersonRequestDto', () => {
  it.each([{}, { notifyGroups: null }, { notifyGroups: ['acting', 'creator'] }])(
    'accepts %j',
    async (body) => {
      expect(await errorsOf(FollowPersonRequestDto, body)).toHaveLength(0);
    },
  );

  it.each([
    { notifyGroups: ['producer'] },
    { notifyGroups: [] },
    { notifyGroups: ['acting', 'acting'] },
    { notifyGroups: ['acting', 'directing', 'writing', 'creator', 'acting'] },
    { notifyGroups: 'acting' },
    { unknown: true },
  ])('rejects %j', async (body) => {
    expect((await errorsOf(FollowPersonRequestDto, body)).length).toBeGreaterThan(0);
  });
});

describe('PersonParamsDto', () => {
  it('accepts a positive int4', async () => {
    expect(await errorsOf(PersonParamsDto, { tmdbId: '6193' })).toHaveLength(0);
  });

  it.each(['0', '-1', 'abc', '2147483648', '1.5'])('rejects %s', async (tmdbId) => {
    expect((await errorsOf(PersonParamsDto, { tmdbId })).length).toBeGreaterThan(0);
  });
});

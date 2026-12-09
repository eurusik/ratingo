import 'reflect-metadata';
import { plainToInstance } from 'class-transformer';
import { validateSync } from 'class-validator';

import { PersonCreditsQueryDto } from './person-credits-query.dto';
import { PersonParamsDto } from './person-params.dto';

const validate = (input: Record<string, unknown>) =>
  validateSync(plainToInstance(PersonCreditsQueryDto, input)).flatMap((error) =>
    Object.values(error.constraints ?? {}),
  );

describe('PersonCreditsQueryDto', () => {
  it('applies defaults', () => {
    const dto = plainToInstance(PersonCreditsQueryDto, {});

    expect(dto).toMatchObject({ upcoming: false, sort: 'newest', limit: 24, offset: 0 });
    expect(validateSync(dto)).toHaveLength(0);
  });

  it('accepts every filter together', () => {
    const dto = plainToInstance(PersonCreditsQueryDto, {
      group: 'directing',
      type: 'show',
      decade: '2010',
      upcoming: 'true',
      sort: 'top',
      limit: '48',
      offset: '96',
    });

    expect(validateSync(dto)).toHaveLength(0);
    expect(dto).toMatchObject({
      group: 'directing',
      type: 'show',
      decade: 2010,
      upcoming: true,
      sort: 'top',
      limit: 48,
      offset: 96,
    });
  });

  it('parses the string false as false', () => {
    expect(plainToInstance(PersonCreditsQueryDto, { upcoming: 'false' }).upcoming).toBe(false);
    expect(plainToInstance(PersonCreditsQueryDto, { upcoming: 'nope' }).upcoming).toBe(false);
  });

  it.each([
    [{ group: 'producing' }, 'group must be one of'],
    [{ type: 'episode' }, 'type must be one of'],
    [{ sort: 'random' }, 'sort must be one of'],
    [{ limit: '49' }, 'limit must not be greater than 48'],
    [{ limit: '0' }, 'limit must not be less than 1'],
    [{ offset: '-1' }, 'offset must not be less than 0'],
    [{ offset: '5001' }, 'offset must not be greater than 5000'],
    [{ decade: '1800' }, 'decade must not be less than 1870'],
    [{ decade: '3000' }, 'decade must not be greater than 2100'],
    [{ decade: 'abc' }, 'decade must be an integer number'],
  ])('rejects %j', (input, message) => {
    expect(validate(input).join(' ')).toContain(message);
  });
});

describe('PersonParamsDto', () => {
  const errorsFor = (tmdbId: unknown) => validateSync(plainToInstance(PersonParamsDto, { tmdbId }));

  it('accepts a positive integer id from the path', () => {
    expect(errorsFor('287')).toHaveLength(0);
  });

  it.each(['0', '-5', 'abc', '1.5', '99999999999'])('rejects %s', (tmdbId) => {
    expect(errorsFor(tmdbId).length).toBeGreaterThan(0);
  });
});

import { loadPerson } from '@/shared/api';
import { personFixture } from '../model/person-fixtures.testing';
import { resolvePerson } from './resolve-person';

jest.mock('@/shared/api', () => ({ loadPerson: jest.fn() }));

jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NOT_FOUND');
  }),
  permanentRedirect: jest.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

const load = jest.mocked(loadPerson);

describe('resolvePerson', () => {
  beforeEach(() => load.mockReset());

  it('returns the person when the slug is canonical', async () => {
    const person = personFixture();
    load.mockResolvedValue(person);

    await expect(resolvePerson('137427-denis-villeneuve')).resolves.toBe(person);
    expect(load).toHaveBeenCalledWith(137427);
  });

  it.each(['abc', '0', '007-bond', '-1', ''])('answers 404 for the bad param %p', async (param) => {
    await expect(resolvePerson(param)).rejects.toThrow('NOT_FOUND');
    expect(load).not.toHaveBeenCalled();
  });

  it('answers 404 when the person is unknown', async () => {
    load.mockResolvedValue(null);

    await expect(resolvePerson('999')).rejects.toThrow('NOT_FOUND');
  });

  it.each(['137427', '137427-old-name', '137427-Denis-Villeneuve'])(
    'redirects %p to the canonical slug',
    async (param) => {
      load.mockResolvedValue(personFixture());

      await expect(resolvePerson(param)).rejects.toThrow(
        'REDIRECT /people/137427-denis-villeneuve',
      );
    },
  );
});

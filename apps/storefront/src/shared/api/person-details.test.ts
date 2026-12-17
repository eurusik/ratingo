import { VISITOR_KIND } from '@ratingo/web-core/visitor';
import { peopleApi } from './people';
import { loadPerson } from './person-details';

jest.mock('./people', () => ({ peopleApi: { getPerson: jest.fn() } }));

const getPerson = jest.mocked(peopleApi.getPerson);

describe('loadPerson', () => {
  beforeEach(() => getPerson.mockReset().mockResolvedValue({ tmdbId: 137427 } as never));

  it.each([VISITOR_KIND.HUMAN, VISITOR_KIND.SEARCH, VISITOR_KIND.AI_SEARCH])(
    'lets the server reuse the person for five minutes for %s',
    async (visitor) => {
      await loadPerson(137427, visitor);

      expect(getPerson).toHaveBeenCalledWith(137427, {
        cache: { revalidateSeconds: 300 },
        visitor,
      });
    },
  );

  it.each([VISITOR_KIND.AI_TRAINING, VISITOR_KIND.OTHER_BOT])(
    'keeps the %s copy out of the server data cache',
    async (visitor) => {
      await loadPerson(137427, visitor);

      expect(getPerson).toHaveBeenCalledWith(137427, { cache: { revalidateSeconds: 0 }, visitor });
    },
  );
});

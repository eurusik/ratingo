import { VISITOR_KIND } from '@ratingo/web-core/visitor';
import { peopleApi } from './people';
import { loadPerson } from './person-details';

jest.mock('./people', () => ({ peopleApi: { getPerson: jest.fn() } }));

const getPerson = jest.mocked(peopleApi.getPerson);

describe('loadPerson', () => {
  beforeEach(() => getPerson.mockReset().mockResolvedValue({ tmdbId: 137427 } as never));

  it.each(Object.values(VISITOR_KIND))(
    'asks the API for a %s visitor past the server data cache, which would key every address apart',
    async (kind) => {
      const visitor = { kind, clientIp: '35.209.221.99' };

      await loadPerson(137427, visitor);

      expect(getPerson).toHaveBeenCalledWith(137427, { cache: { revalidateSeconds: 0 }, visitor });
    },
  );
});

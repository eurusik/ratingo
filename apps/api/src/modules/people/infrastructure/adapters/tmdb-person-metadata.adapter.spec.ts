import { PERSON_FETCH_MODE } from '@/modules/shared/contracts';

import { TmdbPersonMetadataAdapter } from './tmdb-person-metadata.adapter';

describe('TmdbPersonMetadataAdapter', () => {
  it('fetches the person from TMDB in the requested mode', async () => {
    const tmdb = { getPerson: jest.fn().mockResolvedValue(null) };

    await expect(
      new TmdbPersonMetadataAdapter(tmdb as never).fetchPerson(287, PERSON_FETCH_MODE.INTERACTIVE),
    ).resolves.toBeNull();
    expect(tmdb.getPerson).toHaveBeenCalledWith(287, PERSON_FETCH_MODE.INTERACTIVE);
  });
});

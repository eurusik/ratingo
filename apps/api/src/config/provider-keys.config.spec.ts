import omdbConfig from './omdb.config';
import traktConfig from './trakt.config';

const ORIGINAL_ENV = process.env;

describe('optional provider keys', () => {
  afterEach(() => {
    process.env = ORIGINAL_ENV;
  });

  it.each([undefined, '', '   '])('treats a Trakt client id of %p as unset', (value) => {
    process.env = { ...ORIGINAL_ENV, TRAKT_CLIENT_ID: value };
    expect(traktConfig().clientId).toBeUndefined();
  });

  it.each([undefined, '', '   '])('treats an OMDb key of %p as unset', (value) => {
    process.env = { ...ORIGINAL_ENV, OMDB_API_KEY: value };
    expect(omdbConfig().apiKey).toBeUndefined();
  });

  it('keeps a configured key without surrounding whitespace', () => {
    process.env = { ...ORIGINAL_ENV, TRAKT_CLIENT_ID: ' trakt-id ', OMDB_API_KEY: ' omdb-key ' };
    expect(traktConfig().clientId).toBe('trakt-id');
    expect(omdbConfig().apiKey).toBe('omdb-key');
  });
});

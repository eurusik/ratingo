import { CreditsMapper } from './credits.mapper';
import { Credits } from '@/modules/shared/contracts';

describe('CreditsMapper', () => {
  it('should map cast members correctly with slug and personId', () => {
    const credits: Credits = {
      cast: [
        {
          tmdbId: 123,
          name: 'Brad Pitt',
          character: 'Tyler Durden',
          profilePath: '/brad.jpg',
          order: 0,
        },
      ],
      crew: [],
    };

    const result = CreditsMapper.toDto(credits);

    expect(result?.cast[0]).toEqual({
      tmdbId: 123,
      personId: 'tmdb:123',
      slug: 'brad-pitt',
      name: 'Brad Pitt',
      character: 'Tyler Durden',
      profilePath: '/brad.jpg',
      order: 0,
    });
  });

  it('should map crew members correctly with slug and personId', () => {
    const credits: Credits = {
      cast: [],
      crew: [
        {
          tmdbId: 456,
          name: 'David Fincher',
          job: 'Director',
          department: 'Directing',
          profilePath: '/david.jpg',
        },
      ],
    };

    const result = CreditsMapper.toDto(credits);

    expect(result?.crew[0]).toEqual({
      tmdbId: 456,
      personId: 'tmdb:456',
      slug: 'david-fincher',
      name: 'David Fincher',
      job: 'Director',
      department: 'Directing',
      profilePath: '/david.jpg',
    });
  });

  const slugOf = (name: string): string | null =>
    CreditsMapper.toDto({
      cast: [{ tmdbId: 1, name, order: 0, character: '', profilePath: '' }],
      crew: [],
    })?.cast[0].slug ?? null;

  it('should transliterate Ukrainian names into readable slugs', () => {
    expect(slugOf('Джинніфер Ґудвін')).toBe('dzhynnifer-gudvin');
    expect(slugOf('Олександр Ярема')).toBe('oleksandr-yarema');
    expect(slugOf('Ірина Білик')).toBe('iryna-bilyk');
    expect(slugOf('Ольга Сумська-Щербак')).toBe('olha-sumska-shcherbak');
  });

  it('should strip diacritics instead of dropping the letters', () => {
    expect(slugOf('Penélope Cruz')).toBe('penelope-cruz');
    expect(slugOf('Zoë Kravitz')).toBe('zoe-kravitz');
    expect(slugOf('Björk')).toBe('bjork');
  });

  it('should keep short names instead of falling back to an id', () => {
    expect(slugOf('Bo')).toBe('bo');
    expect(slugOf('50 Cent')).toBe('50-cent');
  });

  it('should fall back to a neutral slug when no letters survive', () => {
    expect(slugOf('渡辺 謙')).toBe('person');
  });

  it('should return null slug for an empty or blank name', () => {
    expect(slugOf('')).toBeNull();
    expect(slugOf('   ')).toBeNull();
  });

  it('should never put the person id into the slug', () => {
    expect(slugOf('Brad Pitt')).not.toMatch(/tmdb|\d/);
  });

  it('should generate slugs correctly handling special characters', () => {
    const credits: Credits = {
      cast: [
        { tmdbId: 1, name: 'Robert Downey Jr.', order: 0, character: '', profilePath: '' },
        { tmdbId: 2, name: "Lupita Nyong'o", order: 1, character: '', profilePath: '' },
        { tmdbId: 3, name: 'Mads Mikkelsen', order: 2, character: '', profilePath: '' },
      ],
      crew: [],
    };

    const result = CreditsMapper.toDto(credits);

    expect(result?.cast[0].slug).toBe('robert-downey-jr');
    expect(result?.cast[1].slug).toBe('lupita-nyongo');
    expect(result?.cast[2].slug).toBe('mads-mikkelsen');
  });

  it('should return null if input is null', () => {
    expect(CreditsMapper.toDto(null)).toBeNull();
  });
});

import { BIOGRAPHY_SOURCE } from '@/modules/people/domain/constants/biography.constants';

import { biographySourceOf } from './biography-source.mapper';

describe('biographySourceOf', () => {
  it.each([BIOGRAPHY_SOURCE.TMDB, BIOGRAPHY_SOURCE.WIKIPEDIA])(
    'reads the stored %s source',
    (source) => {
      expect(biographySourceOf(source)).toBe(source);
    },
  );

  it.each([null, '', 'imdb'])('reads %p as no known source', (value) => {
    expect(biographySourceOf(value)).toBeNull();
  });
});

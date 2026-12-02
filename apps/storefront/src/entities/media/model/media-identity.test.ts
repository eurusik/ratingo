import { getDictionary } from '@/shared/i18n';
import { mediaIdentity } from './media-identity';

const dict = getDictionary('uk');

describe('mediaIdentity', () => {
  it('joins the type and the year', () => {
    expect(mediaIdentity({ type: 'movie', year: 2024 }, dict)).toBe('Фільм · 2024');
  });

  it('shows only the type when the year is unknown', () => {
    expect(mediaIdentity({ type: 'show' }, dict)).toBe('Серіал');
  });
});

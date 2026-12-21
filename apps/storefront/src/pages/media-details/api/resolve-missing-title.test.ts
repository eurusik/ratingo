import { resolveTitleSlug } from '@/shared/api';
import { pendingTitleOrRedirect } from './resolve-missing-title';

jest.mock('@/shared/api', () => ({ resolveTitleSlug: jest.fn() }));

jest.mock('next/navigation', () => ({
  notFound: jest.fn(() => {
    throw new Error('NOT_FOUND');
  }),
  permanentRedirect: jest.fn((path: string) => {
    throw new Error(`REDIRECT ${path}`);
  }),
}));

const resolve = jest.mocked(resolveTitleSlug);

describe('pendingTitleOrRedirect', () => {
  beforeEach(() => resolve.mockReset());

  it('answers 404 when no title matches the slug', async () => {
    resolve.mockResolvedValue(null);

    await expect(pendingTitleOrRedirect('show', 'fill')).rejects.toThrow('NOT_FOUND');
  });

  it('permanently redirects a renamed slug to the current one', async () => {
    resolve.mockResolvedValue({ status: 'ready', slug: 'pochatok' });

    await expect(pendingTitleOrRedirect('movie', 'inception')).rejects.toThrow(
      'REDIRECT /movies/pochatok',
    );
  });

  it('answers 404 instead of redirecting to itself', async () => {
    resolve.mockResolvedValue({ status: 'ready', slug: 'strila' });

    await expect(pendingTitleOrRedirect('show', 'strila')).rejects.toThrow('NOT_FOUND');
  });

  it('hands a title that is still importing to the page', async () => {
    resolve.mockResolvedValue({
      status: 'pending',
      slug: 'pryhody-dzheki-chana',
      tmdbId: 240,
      title: 'Пригоди Джекі Чана',
    });

    await expect(pendingTitleOrRedirect('show', 'pryhody-dzheki-chana')).resolves.toEqual({
      type: 'show',
      slug: 'pryhody-dzheki-chana',
      tmdbId: 240,
      title: 'Пригоди Джекі Чана',
    });
  });
});

import { render } from '@testing-library/react';
import { useTitleImport } from '@/entities/media';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { RouteCommitSignal, previousRoutePath } from '@/shared/lib';
import { PendingTitle } from './pending-title';

let mockPathname = '/movies/a-movie';
const mockRouter = {
  back: jest.fn(),
  refresh: jest.fn(),
  replace: jest.fn((href: string) => {
    mockPathname = href;
  }),
};
jest.mock('next/navigation', () => ({
  usePathname: () => mockPathname,
  useRouter: () => mockRouter,
}));
jest.mock('@/entities/media', () => ({
  ...jest.requireActual<typeof import('@/entities/media')>('@/entities/media'),
  useTitleImport: jest.fn(),
}));

function finishImportWith(slug: string) {
  jest.mocked(useTitleImport).mockReturnValue({
    titleImport: null,
    start: (_title, _tmdbId, onReady) => onReady(slug),
    cancel: jest.fn(),
  });
}

function page(showsImport: boolean) {
  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      <RouteCommitSignal />
      {showsImport ? (
        <PendingTitle title={{ type: 'movie', slug: 'a-movie', tmdbId: 7, title: 'Фільм' }} />
      ) : null}
    </I18nProvider>
  );
}

describe('PendingTitle', () => {
  beforeAll(() => {
    jest.spyOn(window, 'scrollTo').mockImplementation(() => {});
  });

  it('leaves no import page behind the imported title, so back never returns to it', () => {
    finishImportWith('a-movie-2026');

    const { rerender } = render(page(true));
    expect(mockRouter.replace).toHaveBeenCalledWith('/movies/a-movie-2026');
    rerender(page(false));

    expect(previousRoutePath()).toBeUndefined();
  });
});

import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { moderationApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { MoreMenu } from './more-menu';

jest.mock('next/navigation', () => ({
  usePathname: () => '/movies/dune',
  useRouter: () => ({ push: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: jest.fn(),
  tokenStorage: { getRefreshToken: () => null },
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  libraryApi: {
    getSaveStatuses: jest.fn(async () => ({})),
    getViewerMarks: jest.fn(async () => ({})),
    getMediaState: jest.fn(async () => null),
  },
  moderationApi: {
    getFixContext: jest.fn(() => new Promise(() => {})),
    startTitleRefresh: jest.fn(() => new Promise(() => {})),
  },
}));

const DUNE = { mediaItemId: 'dune-id', slug: 'dune-2', title: 'Дюна', type: 'movie' as const };

async function openMenu(canModerate: boolean) {
  jest
    .mocked(useAuth)
    .mockReturnValue({ canModerate, isAuthenticated: true, isLoading: false } as never);
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <MoreMenu media={DUNE} className="flex" />
      </I18nProvider>
    </QueryClientProvider>,
  );
  fireEvent.click(screen.getByRole('button', { name: 'Ще дії: Дюна' }));
  await screen.findByRole('menuitem', { name: 'Поділитися' });
}

describe('fixing a title from its menu', () => {
  it('is offered to an admin and opens the choice of the text', async () => {
    await openMenu(true);
    fireEvent.click(screen.getByRole('menuitem', { name: 'Виправити' }));

    expect(await screen.findByRole('dialog', { name: 'Що виправити?' })).toBeInTheDocument();
    expect(moderationApi.getFixContext).toHaveBeenCalledWith(
      { mediaItemId: 'dune-id' },
      expect.anything(),
    );
  });

  it('is not offered to a viewer', async () => {
    await openMenu(false);

    expect(screen.queryByRole('menuitem', { name: 'Виправити' })).not.toBeInTheDocument();
  });
});

describe('refreshing a title from its menu', () => {
  it('is not offered to a viewer', async () => {
    await openMenu(false);

    expect(screen.queryByRole('menuitem', { name: /^Оновити дані/ })).not.toBeInTheDocument();
  });

  it('starts the refresh and shows that it runs', async () => {
    await openMenu(true);
    const item = screen.getByRole('menuitem', { name: /^Оновити дані/ });
    expect(item).toHaveTextContent('Ваші правки лишаться');
    fireEvent.click(item);

    expect(moderationApi.startTitleRefresh).toHaveBeenCalledWith('dune-id');
    fireEvent.click(await screen.findByRole('button', { name: 'Ще дії: Дюна' }));
    expect(await screen.findByText('Оновлюємо…')).toBeInTheDocument();
  });
});

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { SaveButton } from './save-button';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  libraryApi: { getSaveStatuses: jest.fn(), getViewerMarks: jest.fn() },
}));
jest.mock('./save-menu-button', () => {
  throw new Error('chunk is gone');
});

const DUNE = { mediaItemId: 'dune-id', title: 'Дюна', type: 'movie', slug: 'dune' } as const;
const FAILED = 'Не вдалося відкрити меню. Спробуйте ще раз.';

async function renderWatchedMovie() {
  jest.mocked(useAuth).mockReturnValue({ isAuthenticated: true } as ReturnType<typeof useAuth>);
  jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({});
  jest
    .mocked(libraryApi.getViewerMarks)
    .mockResolvedValue({ 'dune-id': { rating: 80, state: 'completed', rewatch: null } });
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <SaveButton media={DUNE} />
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return screen.findByRole('button', { name: '«Дюна» переглянуто. Відкрити меню' });
}

describe('SaveButton when the menu code cannot load', () => {
  let logged: jest.SpyInstance;

  beforeEach(() => {
    logged = jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => logged.mockRestore());

  it('stays quiet when the viewer only moved the focus over the button', async () => {
    const button = await renderWatchedMovie();

    act(() => button.focus());

    await waitFor(() =>
      expect(logged).toHaveBeenCalledWith('Loading the save menu failed', expect.anything()),
    );
    expect(screen.queryByText(FAILED)).not.toBeInTheDocument();
  });

  it('says so when the viewer tapped to open the menu', async () => {
    fireEvent.click(await renderWatchedMovie());

    expect(await screen.findByText(FAILED)).toBeInTheDocument();
  });
});

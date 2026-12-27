import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import { libraryApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { SaveButton } from './save-button';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: () => ({ isAuthenticated: true }) }));
jest.mock('@/shared/api', () => ({
  libraryApi: {
    getSaveStatuses: jest.fn(),
    getViewerMarks: jest.fn(),
    save: jest.fn(),
    unsave: jest.fn(),
    addViewing: jest.fn(),
    removeViewing: jest.fn(),
  },
}));

const DUNE = { mediaItemId: 'dune-id', title: 'Дюна', type: 'movie', slug: 'dune' } as const;
const WATCHED_DUNE = '«Дюна» переглянуто. Відкрити меню';
const AGAIN_DUNE = 'Хочу подивитись ще раз «Дюна». Відкрити меню';
const NOT_SAVED = { isForLater: false, isConsidering: false };
const FOR_LATER_ONLY = { isForLater: true, isConsidering: false };

function renderSaveButton() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <SaveButton media={DUNE} />
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('watching a movie again from its card', () => {
  let server = NOT_SAVED;
  let rating: number | null = 80;

  const viewing = { id: 'v', number: 2, watchedAt: '2026-12-27T10:00:00Z', dateKnown: true };
  const watchAgain = async (button: string) => {
    fireEvent.click(await screen.findByRole('button', { name: button }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Переглянуто ще раз' }));
  };

  beforeEach(() => {
    server = NOT_SAVED;
    rating = 80;
    jest.mocked(libraryApi.getViewerMarks).mockImplementation(async () => ({
      'dune-id': { rating, state: 'completed', rewatch: null },
    }));
    jest.mocked(libraryApi.getSaveStatuses).mockImplementation(async () => ({ 'dune-id': server }));
    jest.mocked(libraryApi.save).mockImplementation(async () => {
      server = FOR_LATER_ONLY;
      return server;
    });
    jest.mocked(libraryApi.addViewing).mockImplementation(async () => {
      server = NOT_SAVED;
      return [viewing];
    });
    jest.mocked(libraryApi.removeViewing).mockResolvedValue([]);
  });

  afterEach(() => jest.clearAllMocks());

  it('records one viewing, takes the movie off the list and offers to change the score', async () => {
    server = FOR_LATER_ONLY;
    renderSaveButton();
    await watchAgain(AGAIN_DUNE);

    expect(await screen.findByText('Переглянуто ще раз: Дюна')).toBeInTheDocument();
    expect(await screen.findByRole('link', { name: 'Змінити оцінку' })).toHaveAttribute(
      'href',
      '/movies/dune',
    );
    expect(await screen.findByRole('button', { name: WATCHED_DUNE })).toBeInTheDocument();
    await waitFor(() => expect(libraryApi.addViewing).toHaveBeenCalledTimes(1));
    expect(libraryApi.addViewing).toHaveBeenCalledWith('dune-id', expect.any(String));
    expect(libraryApi.unsave).not.toHaveBeenCalled();
  });

  it('undoes that viewing only and returns the movie to its list', async () => {
    rating = null;
    server = FOR_LATER_ONLY;
    renderSaveButton();
    await watchAgain(AGAIN_DUNE);
    expect(await screen.findByRole('link', { name: 'Оцінити' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Скасувати' }));

    await waitFor(() => expect(server).toEqual(FOR_LATER_ONLY));
    const [[, added]] = jest.mocked(libraryApi.addViewing).mock.calls;
    expect(libraryApi.removeViewing).toHaveBeenCalledWith('dune-id', added);
    expect(await screen.findByRole('button', { name: AGAIN_DUNE })).toBeInTheDocument();
  });

  it('undo leaves a movie that was not on a list off it', async () => {
    renderSaveButton();
    await watchAgain(WATCHED_DUNE);

    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));

    await waitFor(() => expect(libraryApi.removeViewing).toHaveBeenCalled());
    expect(libraryApi.save).not.toHaveBeenCalled();
  });

  it('puts the list back and explains when the viewing is not recorded', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    server = FOR_LATER_ONLY;
    jest.mocked(libraryApi.addViewing).mockRejectedValue(new Error('offline'));
    renderSaveButton();
    await watchAgain(AGAIN_DUNE);

    expect(
      await screen.findByText('Не вдалося оновити перегляди. Спробуйте ще раз.'),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: AGAIN_DUNE })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Скасувати' })).not.toBeInTheDocument(),
    );
  });
});

import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import { episodeProgressApi, libraryApi, type UserMediaState, type ViewerMark } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { SaveButton } from './save-button';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));
jest.mock('@/shared/api', () => ({
  episodeProgressApi: { markWatched: jest.fn(), markUnwatched: jest.fn() },
  libraryApi: {
    getSaveStatuses: jest.fn(),
    getViewerMarks: jest.fn(),
    getMediaState: jest.fn(),
    save: jest.fn(),
    unsave: jest.fn(),
    startRewatch: jest.fn(),
    stopRewatch: jest.fn(),
    cancelRewatch: jest.fn(),
  },
}));

const ANDOR = { mediaItemId: 'andor-id', title: 'Андор', type: 'show', slug: 'andor' } as const;
const WATCHED = '«Андор» переглянуто. Відкрити меню';
const PLANNED_AGAIN = 'Передивитись «Андор» потім. Відкрити меню';
const WATCHING = 'Дивлюсь «Андор». Відкрити меню';
const NOT_SAVED = { isForLater: false, isConsidering: false };
const FOR_LATER = { isForLater: true, isConsidering: false };
const FAILED = 'Не вдалося оновити повторний перегляд. Спробуйте ще раз.';

const FINISHED: ViewerMark = { state: 'completed', rating: 80, rewatch: null };
const REWATCHING: ViewerMark = {
  state: 'watching',
  rating: 80,
  rewatch: { viewingId: 'second-viewing', number: 2 },
};

describe('watching a show again from its card', () => {
  let mark = FINISHED;
  let saved = NOT_SAVED;

  const renderCard = () => {
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <SaveButton media={ANDOR} />
          <ToastProvider />
        </I18nProvider>
      </QueryClientProvider>,
    );
  };
  const choose = async (button: string, item: string) => {
    fireEvent.click(await screen.findByRole('button', { name: button }));
    fireEvent.click(await screen.findByRole('menuitem', { name: item }));
  };
  const undo = async () =>
    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));

  beforeEach(() => {
    mark = FINISHED;
    saved = NOT_SAVED;
    jest.mocked(libraryApi.getViewerMarks).mockImplementation(async () => ({ 'andor-id': mark }));
    jest.mocked(libraryApi.getSaveStatuses).mockImplementation(async () => ({ 'andor-id': saved }));
    jest.mocked(libraryApi.getMediaState).mockImplementation(
      async () =>
        ({
          ...mark,
          mediaItemId: 'andor-id',
          continuePoint: { season: 1, episode: 2, episodeId: 'episode-2' },
        }) as UserMediaState,
    );
    jest.mocked(libraryApi.save).mockImplementation(async () => (saved = FOR_LATER));
    jest.mocked(libraryApi.startRewatch).mockImplementation(async (_id, viewingId) => {
      mark = { ...REWATCHING, rewatch: { viewingId, number: 2 } };
      saved = NOT_SAVED;
    });
    jest.mocked(libraryApi.stopRewatch).mockImplementation(async () => {
      mark = FINISHED;
    });
    jest.mocked(libraryApi.cancelRewatch).mockImplementation(async () => {
      mark = FINISHED;
    });
    jest.mocked(episodeProgressApi.markWatched).mockResolvedValue(undefined);
    jest.mocked(episodeProgressApi.markUnwatched).mockResolvedValue(undefined);
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('starts it over at once and takes it off the plan', async () => {
    saved = FOR_LATER;
    let answer = () => {};
    jest.mocked(libraryApi.startRewatch).mockReturnValue(
      new Promise((resolve) => {
        answer = () => {
          mark = REWATCHING;
          saved = NOT_SAVED;
          resolve();
        };
      }),
    );
    renderCard();

    await choose(PLANNED_AGAIN, 'Дивлюсь ще раз');

    expect(await screen.findByRole('button', { name: WATCHING })).toBeInTheDocument();
    expect(
      await screen.findByText('Дивитесь ще раз: Андор. Старі позначки збережено'),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(libraryApi.startRewatch).toHaveBeenCalledWith('andor-id', expect.any(String)),
    );
    answer();
    await waitFor(() => expect(libraryApi.getViewerMarks).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: WATCHING })).toBeInTheDocument();
  });

  it('undo cancels that rewatch and puts the show back on its list', async () => {
    saved = FOR_LATER;
    renderCard();
    await choose(PLANNED_AGAIN, 'Дивлюсь ще раз');

    await undo();

    await waitFor(() => expect(libraryApi.save).toHaveBeenCalledWith('andor-id', 'for_later'));
    const [[, started]] = jest.mocked(libraryApi.startRewatch).mock.calls;
    expect(libraryApi.cancelRewatch).toHaveBeenCalledWith('andor-id', started);
    expect(await screen.findByRole('button', { name: PLANNED_AGAIN })).toBeInTheDocument();
  });

  it('shows the show as watched again and explains when the start fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(libraryApi.startRewatch).mockRejectedValue(new Error('offline'));
    renderCard();

    await choose(WATCHED, 'Дивлюсь ще раз');

    expect(await screen.findByText(FAILED)).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: WATCHED })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Скасувати' })).not.toBeInTheDocument(),
    );
    expect(libraryApi.cancelRewatch).not.toHaveBeenCalled();
  });

  it('stops the rewatch and goes on with the same one after undo', async () => {
    mark = REWATCHING;
    renderCard();

    await choose(WATCHING, 'Зупинити повторний перегляд');

    expect(await screen.findByText('Повторний перегляд зупинено: Андор')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: WATCHED })).toBeInTheDocument();
    expect(libraryApi.stopRewatch).toHaveBeenCalledWith('andor-id', 'second-viewing');

    await undo();

    await waitFor(() =>
      expect(libraryApi.startRewatch).toHaveBeenCalledWith('andor-id', 'second-viewing'),
    );
    expect(await screen.findByRole('button', { name: WATCHING })).toBeInTheDocument();
  });

  it('marks the next episode of the rewatch and takes it back', async () => {
    mark = REWATCHING;
    renderCard();

    await choose(WATCHING, 'Переглянуто С1 · Е2');

    expect(await screen.findByText('Переглянуто: Андор С1 · Е2')).toBeInTheDocument();
    await waitFor(() => expect(episodeProgressApi.markWatched).toHaveBeenCalledWith('episode-2'));

    await undo();

    await waitFor(() => expect(episodeProgressApi.markUnwatched).toHaveBeenCalledWith('episode-2'));
  });

  it('names the episode when marking it fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    mark = REWATCHING;
    jest.mocked(episodeProgressApi.markWatched).mockRejectedValue(new Error('offline'));
    renderCard();

    await choose(WATCHING, 'Переглянуто С1 · Е2');

    expect(await screen.findByText('Не вдалося позначити: Андор С1 · Е2')).toBeInTheDocument();
  });

  it('offers neither stopping nor marking for an ordinary first watch', async () => {
    mark = { ...REWATCHING, rewatch: null };
    saved = FOR_LATER;
    renderCard();

    fireEvent.click(await screen.findByRole('button', { name: WATCHING }));

    await screen.findByRole('menuitem', { name: 'Відкрити' });
    expect(screen.queryByRole('menuitem', { name: /Зупинити/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Переглянуто/ })).not.toBeInTheDocument();
  });
});

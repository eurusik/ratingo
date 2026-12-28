import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import {
  episodeProgressApi,
  libraryApi,
  type ShowProgress,
  type UserMediaState,
} from '@/shared/api';
import { packSeasons } from '@/entities/episode';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { HeroActions, type ActionMedia } from './hero-actions';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));
jest.mock('@/shared/api', () => ({
  catalogApi: {},
  episodeProgressApi: { getShowProgress: jest.fn(), markWatched: jest.fn() },
  libraryApi: {
    getSaveStatuses: jest.fn(),
    getViewerMarks: jest.fn(),
    getMediaState: jest.fn(),
    startRewatch: jest.fn(),
    stopRewatch: jest.fn(),
    cancelRewatch: jest.fn(),
  },
}));

const episode = (number: number, title: string) => ({
  id: `e${number}`,
  seasonNumber: 1,
  number,
  title,
  airDate: '2024-02-27',
});
const SHOGUN: ActionMedia = {
  mediaItemId: 'shogun-id',
  slug: 'shogun',
  title: 'Сьоґун',
  type: 'show',
  showId: 'shogun-show',
  seasons: [{ number: 1, episodes: [episode(1, 'Анджін'), episode(2, 'Слуги')] }],
};
const START_OVER = 'Дивлюсь ще раз';

describe('watching a finished show again from its page', () => {
  let state: Pick<UserMediaState, 'state' | 'rewatch'>;
  let watched: string[];
  let newEpisodeIds: string[];

  const progress = (): ShowProgress => ({
    showId: 'shogun-show',
    seasons: [
      {
        seasonNumber: 1,
        watchedCount: watched.length,
        totalCount: 2,
        watchedEpisodeIds: [...watched],
      },
    ],
    rewatch: state.rewatch ? { ...state.rewatch, newEpisodeIds } : null,
  });
  const rewatching = (viewingId = 'second') => {
    state = { state: 'watching', rewatch: { viewingId, number: 2 } };
    watched = [];
  };
  const finished = () => {
    state = { state: 'completed', rewatch: null };
    watched = ['e1', 'e2'];
  };
  const renderPage = () => {
    const { seasons = [], ...pageMedia } = SHOGUN;
    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
    });
    render(
      <QueryClientProvider client={queryClient}>
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <HeroActions media={pageMedia} packedSeasons={packSeasons(seasons)} />
          <ToastProvider />
        </I18nProvider>
      </QueryClientProvider>,
    );
  };

  beforeEach(() => {
    finished();
    newEpisodeIds = [];
    jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({});
    jest.mocked(libraryApi.getViewerMarks).mockResolvedValue({});
    jest
      .mocked(libraryApi.getMediaState)
      .mockImplementation(
        async () => ({ mediaItemId: 'shogun-id', rating: 80, ...state }) as UserMediaState,
      );
    jest.mocked(episodeProgressApi.getShowProgress).mockImplementation(async () => progress());
    jest
      .mocked(libraryApi.startRewatch)
      .mockImplementation(async (_id, viewingId) => rewatching(viewingId));
    jest.mocked(libraryApi.stopRewatch).mockImplementation(async () => finished());
    jest.mocked(libraryApi.cancelRewatch).mockImplementation(async () => finished());
  });

  afterEach(() => {
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('starts from the first episode before the server answers', async () => {
    let answer = () => {};
    jest.mocked(libraryApi.startRewatch).mockImplementation(
      (_id, viewingId) =>
        new Promise((resolve) => {
          answer = () => {
            rewatching(viewingId);
            resolve();
          };
        }),
    );
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: START_OVER }));

    expect(await screen.findByText('2-й перегляд')).toBeInTheDocument();
    expect(screen.getByText('0/2')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Позначити переглянутою: Анджін' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: START_OVER })).not.toBeInTheDocument();

    await waitFor(() => expect(libraryApi.startRewatch).toHaveBeenCalled());
    await act(async () => answer());
    expect(screen.getByText('0/2')).toBeInTheDocument();
  });

  it('brings the finished show back on undo', async () => {
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: START_OVER }));

    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));

    expect(await screen.findByText('2/2')).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: START_OVER })).toBeInTheDocument();
    const [[, started]] = jest.mocked(libraryApi.startRewatch).mock.calls;
    await waitFor(() =>
      expect(libraryApi.cancelRewatch).toHaveBeenCalledWith('shogun-id', started),
    );
  });

  it('brings the finished show back when the server refuses', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(libraryApi.startRewatch).mockRejectedValue(new Error('offline'));
    renderPage();
    fireEvent.click(await screen.findByRole('button', { name: START_OVER }));

    expect(
      await screen.findByText('Не вдалося оновити повторний перегляд. Спробуйте ще раз.'),
    ).toBeInTheDocument();
    expect(await screen.findByText('2/2')).toBeInTheDocument();
  });

  it('stops the rewatch from the more menu', async () => {
    rewatching();
    renderPage();
    await screen.findByText('2-й перегляд');

    fireEvent.click(screen.getByRole('button', { name: 'Ще дії: Сьоґун' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Зупинити повторний перегляд' }));

    await waitFor(() => expect(libraryApi.stopRewatch).toHaveBeenCalledWith('shogun-id', 'second'));
    expect(await screen.findByText('2/2')).toBeInTheDocument();
  });

  it('offers an episode that came out during the rewatch apart from it', async () => {
    rewatching();
    newEpisodeIds = ['e2'];
    jest.mocked(episodeProgressApi.markWatched).mockResolvedValue(undefined);
    renderPage();

    expect(await screen.findByText('Нова серія: С1 · Е2')).toBeInTheDocument();
    expect(screen.getByText('0/1')).toBeInTheDocument();
    fireEvent.click(
      screen.getByRole('button', { name: 'Позначити переглянутою нову серію С1 · Е2' }),
    );

    await waitFor(() => expect(episodeProgressApi.markWatched).toHaveBeenCalledWith('e2'));
    expect(screen.getByText('0/1')).toBeInTheDocument();
  });
});

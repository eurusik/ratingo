import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import { useAuth } from '@ratingo/web-core/auth';
import {
  catalogApi,
  episodeProgressApi,
  libraryApi,
  type MediaSaveStatus,
  type MovieDetails,
  type UserMediaState,
} from '@/shared/api';
import { packSeasons } from '@/entities/episode';
import { closeAuth, useAuthRequest } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { CommunityLine } from './community-line';
import { HeroActions, type ActionMedia } from './hero-actions';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: jest.fn(),
  tokenStorage: { getRefreshToken: () => 'refresh-token' },
}));
jest.mock('@/shared/api', () => ({
  catalogApi: { getMovieBySlug: jest.fn() },
  episodeProgressApi: { getShowProgress: jest.fn() },
  libraryApi: {
    getSaveStatuses: jest.fn(),
    getViewerMarks: jest.fn(),
    getMediaState: jest.fn(),
    setRating: jest.fn(),
    removeFromLibrary: jest.fn(),
    save: jest.fn(),
    unsave: jest.fn(),
    addViewing: jest.fn(),
    removeViewing: jest.fn(),
  },
}));

const DUNE: ActionMedia = {
  mediaItemId: 'dune-id',
  slug: 'dune-2',
  title: 'Дюна: Частина друга',
  type: 'movie',
};
const SHOGUN: ActionMedia = {
  mediaItemId: 'shogun-id',
  slug: 'shogun',
  title: 'Сьоґун',
  type: 'show',
  seasonCount: 2,
  episodeCount: 20,
};
const FOR_LATER: MediaSaveStatus = { isForLater: true, isConsidering: false };
const NOT_SAVED: MediaSaveStatus = { isForLater: false, isConsidering: false };

function signIn(isAuthenticated: boolean) {
  jest
    .mocked(useAuth)
    .mockReturnValue({ isAuthenticated, isLoading: false } as ReturnType<typeof useAuth>);
}

function AuthRequestProbe() {
  const request = useAuthRequest();
  return request ? <p>auth requested</p> : null;
}

function renderActions(media: ActionMedia) {
  const { seasons, ...pageMedia } = media;
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <HeroActions media={pageMedia} packedSeasons={seasons && packSeasons(seasons)} />
        <CommunityLine title={media} fromPage={{ raters: [], ratingCount: 1 }} />
        <AuthRequestProbe />
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function stateWith(rating: number | null): UserMediaState {
  return { mediaItemId: 'dune-id', rating, state: 'completed' } as UserMediaState;
}

describe('HeroActions', () => {
  let saved = NOT_SAVED;

  beforeEach(() => {
    saved = NOT_SAVED;
    jest.mocked(libraryApi.getSaveStatuses).mockImplementation(async () => ({ 'dune-id': saved }));
    jest.mocked(libraryApi.getViewerMarks).mockResolvedValue({});
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(null);
    jest.mocked(libraryApi.setRating).mockImplementation(async (_id, rating) => stateWith(rating));
    jest.mocked(libraryApi.save).mockImplementation(async () => {
      saved = FOR_LATER;
      return saved;
    });
    jest.mocked(libraryApi.unsave).mockImplementation(async () => {
      saved = NOT_SAVED;
      return saved;
    });
  });

  afterEach(() => {
    act(() => closeAuth());
    jest.clearAllMocks();
  });

  it('replaces the community numbers of the page once the viewer has rated', async () => {
    signIn(true);
    jest.mocked(catalogApi.getMovieBySlug).mockResolvedValue({
      stats: { communityAverageRating: 80, communityRatingCount: 2 },
    } as MovieDetails);
    renderActions(DUNE);
    expect(screen.getByText('1 оцінка')).toBeInTheDocument();

    fireEvent.click(await screen.findByRole('button', { name: 'Оцінити' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Топ/ }));

    expect(await screen.findByText('глядачі 8,0')).toBeInTheDocument();
  });

  it('rates a movie with a preset and turns the main action into the watched score', async () => {
    signIn(true);
    renderActions(DUNE);

    fireEvent.click(await screen.findByRole('button', { name: 'Оцінити' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Топ/ }));

    await waitFor(() => expect(libraryApi.setRating).toHaveBeenCalledWith('dune-id', 90, 'movie'));
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(
      await screen.findByRole('button', { name: 'Переглянуто, 9,0. Змінити оцінку' }),
    ).toBeInTheDocument();
  });

  it('keeps the placeholder until it knows that the movie is already in the plan', async () => {
    let answer = (_statuses: Record<string, MediaSaveStatus>) => {};
    jest
      .mocked(libraryApi.getSaveStatuses)
      .mockReturnValue(new Promise((resolve) => (answer = resolve)));
    signIn(true);
    renderActions(DUNE);
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Хочу подивитись' })).not.toBeInTheDocument();

    await act(async () => answer({ 'dune-id': FOR_LATER }));
    expect(await screen.findByRole('button', { name: 'Хочу подивитись' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('offers to watch a movie again once it is watched, even without a rating', async () => {
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(stateWith(null));
    signIn(true);
    renderActions(DUNE);

    expect(await screen.findByRole('button', { name: 'Переглянуто. Оцінити' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Хочу подивитись' })).not.toBeInTheDocument();

    const again = screen.getByRole('button', { name: 'Передивитись потім' });
    expect(again).toHaveAttribute('aria-pressed', 'false');
    fireEvent.click(again);

    await waitFor(() => expect(again).toHaveAttribute('aria-pressed', 'true'));
    expect(libraryApi.save).toHaveBeenCalledWith('dune-id', 'for_later');
  });

  it('keeps watch-again on for a watched movie saved for it and lets go on a tap', async () => {
    saved = FOR_LATER;
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(stateWith(80));
    signIn(true);
    renderActions(DUNE);

    const button = await screen.findByRole('button', { name: 'Передивитись потім' });
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'true'));

    fireEvent.click(button);
    await waitFor(() => expect(button).toHaveAttribute('aria-pressed', 'false'));
    expect(libraryApi.unsave).toHaveBeenCalledWith('dune-id', 'for_later');
  });

  it.each([
    ['rated before', stateWith(80), 'Моя оцінка 8,0. Змінити оцінку'],
    ['watched without a rating', stateWith(null), 'Оцінити'],
  ])('keeps a movie saved to watch again when it was %s', async (_case, before, rate) => {
    saved = FOR_LATER;
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(before);
    signIn(true);
    renderActions(DUNE);

    fireEvent.click(await screen.findByRole('button', { name: rate }));
    fireEvent.click(await screen.findByRole('radio', { name: /Топ/ }));

    await waitFor(() => expect(libraryApi.setRating).toHaveBeenCalledWith('dune-id', 90, 'movie'));
    fireEvent.click(screen.getByRole('button', { name: 'Готово' }));
    expect(
      await screen.findByRole('button', { name: 'Моя оцінка 9,0. Змінити оцінку' }),
    ).toBeInTheDocument();
    expect(libraryApi.unsave).not.toHaveBeenCalled();
    expect(saved).toEqual(FOR_LATER);
  });

  it('records a planned rewatch with one tap and opens the rating from the message', async () => {
    saved = FOR_LATER;
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(stateWith(80));
    jest.mocked(libraryApi.addViewing).mockImplementation(async () => {
      saved = NOT_SAVED;
      return [];
    });
    signIn(true);
    renderActions(DUNE);

    fireEvent.click(await screen.findByRole('button', { name: 'Переглянуто ще раз' }));

    expect(
      await screen.findByRole('button', { name: 'Переглянуто, 8,0. Змінити оцінку' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Переглянуто ще раз' })).not.toBeInTheDocument();
    await waitFor(() => expect(libraryApi.addViewing).toHaveBeenCalledTimes(1));

    fireEvent.click(await screen.findByRole('link', { name: 'Змінити оцінку' }));
    expect(await screen.findByRole('radio', { name: /Топ/ })).toBeInTheDocument();
    await waitFor(() =>
      expect(screen.queryByText('Переглянуто ще раз: Дюна')).not.toBeInTheDocument(),
    );
  });

  it('keeps focus on the toggle when a movie joins and leaves the list to watch again', async () => {
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(stateWith(80));
    signIn(true);
    renderActions(DUNE);
    const toggle = await screen.findByRole('button', { name: 'Передивитись потім' });
    act(() => toggle.focus());

    fireEvent.click(toggle);
    expect(await screen.findByRole('button', { name: 'Переглянуто ще раз' })).toBeInTheDocument();
    expect(toggle).toHaveFocus();

    fireEvent.click(toggle);
    await waitFor(() =>
      expect(screen.queryByRole('button', { name: 'Переглянуто ще раз' })).not.toBeInTheDocument(),
    );
    expect(toggle).toHaveFocus();
  });

  it.each([
    ['watched', stateWith(null), true],
    ['not watched', null, false],
  ])('offers watching a %s movie again in the more menu: %p', async (_case, state, offered) => {
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(state);
    signIn(true);
    renderActions(DUNE);
    await screen.findByRole('button', { name: /Оцінити/ });

    await openMoreMenu();

    await screen.findByRole('menuitem', { name: 'Поділитися' });
    expect(screen.queryAllByRole('menuitem', { name: 'Переглянуто ще раз' })).toHaveLength(
      offered ? 1 : 0,
    );
  });

  it('takes a rated movie out of the saved list and offers to undo', async () => {
    saved = FOR_LATER;
    signIn(true);
    renderActions(DUNE);
    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());

    fireEvent.click(await screen.findByRole('button', { name: 'Оцінити' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Сподобалось/ }));

    await waitFor(() => expect(libraryApi.unsave).toHaveBeenCalledWith('dune-id', 'for_later'));
    expect(await screen.findByText('🙂 7,5, прибрано з «Хочу подивитись»')).toBeInTheDocument();
  });

  it('keeps the sheet open after the first pick so the score can be fine-tuned', async () => {
    signIn(true);
    renderActions(DUNE);

    fireEvent.click(await screen.findByRole('button', { name: 'Оцінити' }));
    fireEvent.click(await screen.findByRole('radio', { name: /Норм/ }));

    await waitFor(() => expect(libraryApi.setRating).toHaveBeenCalledWith('dune-id', 50, 'movie'));
    expect(screen.getByRole('slider')).toBeInTheDocument();
    expect(screen.getByRole('radio', { name: /Норм/ })).toBeChecked();
  });

  it('removes a rating from the sheet and offers to undo', async () => {
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(stateWith(75));
    signIn(true);
    renderActions(DUNE);

    fireEvent.click(
      await screen.findByRole('button', { name: 'Переглянуто, 7,5. Змінити оцінку' }),
    );
    fireEvent.click(await screen.findByRole('button', { name: 'Прибрати' }));

    await waitFor(() =>
      expect(libraryApi.setRating).toHaveBeenCalledWith('dune-id', null, 'movie'),
    );
    expect(await screen.findByRole('button', { name: 'Переглянуто. Оцінити' })).toBeInTheDocument();

    expect(await screen.findByText('Оцінку прибрано')).toBeInTheDocument();
    const [undo] = await screen.findAllByRole('button', { name: 'Скасувати' });
    fireEvent.click(undo!);
    await waitFor(() =>
      expect(libraryApi.setRating).toHaveBeenLastCalledWith('dune-id', 75, 'movie'),
    );
  });

  async function openMoreMenu() {
    fireEvent.click(await screen.findByRole('button', { name: 'Ще дії: Дюна: Частина друга' }));
  }

  it('lets a viewer take a title out of the library from the more menu and undo it', async () => {
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(stateWith(80));
    signIn(true);
    renderActions(DUNE);
    await screen.findByRole('button', { name: 'Переглянуто, 8,0. Змінити оцінку' });

    await openMoreMenu();
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Прибрати з бібліотеки' }));

    expect(
      await screen.findByText('Прибрано з бібліотеки: Дюна: Частина друга'),
    ).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Оцінити' })).toBeInTheDocument();

    const [undo] = await screen.findAllByRole('button', { name: 'Скасувати' });
    fireEvent.click(undo!);

    expect(
      await screen.findByRole('button', { name: 'Переглянуто, 8,0. Змінити оцінку' }),
    ).toBeInTheDocument();
    expect(libraryApi.removeFromLibrary).not.toHaveBeenCalled();
  });

  it('offers only sharing in the more menu for a title that is not in the library', async () => {
    signIn(true);
    renderActions(DUNE);
    await screen.findByRole('button', { name: 'Оцінити' });

    await openMoreMenu();

    expect(await screen.findByRole('menuitem', { name: 'Поділитися' })).toBeInTheDocument();
    expect(
      screen.queryByRole('menuitem', { name: 'Прибрати з бібліотеки' }),
    ).not.toBeInTheDocument();
  });

  it('offers only want-to-watch and the release reminder for an upcoming movie', async () => {
    signIn(true);
    renderActions({ ...DUNE, upcoming: 'dated' });

    expect(await screen.findByRole('button', { name: 'Хочу подивитись' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Нагадати/ })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Оцінити' })).not.toBeInTheDocument();
  });

  it('offers only want-to-watch for a movie with no release date yet', async () => {
    signIn(true);
    renderActions({ ...DUNE, upcoming: 'undated' });

    expect(await screen.findByRole('button', { name: 'Хочу подивитись' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Нагадати/ })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Оцінити' })).not.toBeInTheDocument();
  });

  it.each(['dated', 'undated'] as const)(
    'offers want-to-watch and the premiere reminder for a %s show that is not out yet',
    async (upcoming) => {
      signIn(true);
      renderActions({ ...SHOGUN, upcoming });

      expect(await screen.findByRole('button', { name: 'Хочу подивитись' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: /Нагадати про премʼєру/ })).toBeInTheDocument();
      expect(screen.queryByRole('heading', { name: 'Ще не дивитесь?' })).not.toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /Оцінити/ })).not.toBeInTheDocument();
    },
  );

  it('asks a guest to sign in before rating', async () => {
    signIn(false);
    renderActions(DUNE);

    fireEvent.click(screen.getByRole('button', { name: 'Оцінити' }));

    expect(await screen.findByText('auth requested')).toBeInTheDocument();
    expect(libraryApi.setRating).not.toHaveBeenCalled();
  });

  it('offers a guest to sign in and start tracking a show', async () => {
    signIn(false);
    renderActions(SHOGUN);

    fireEvent.click(screen.getByRole('button', { name: 'Увійти й почати' }));

    expect(await screen.findByText('auth requested')).toBeInTheDocument();
  });

  it('shows the start card with seasons and episodes to a signed-in viewer of a show', async () => {
    signIn(true);
    renderActions(SHOGUN);

    expect(await screen.findByRole('heading', { name: 'Ще не дивитесь?' })).toBeInTheDocument();
    expect(screen.getByText('20 серій').closest('p')).toHaveTextContent('2 сезони · 20 серій');
    expect(screen.getByRole('button', { name: 'Хочу подивитись' })).toBeInTheDocument();
  });

  it('shows a viewer who already marks episodes the next one to watch', async () => {
    jest.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: { id: 'user-1' },
    } as ReturnType<typeof useAuth>);
    jest.mocked(episodeProgressApi.getShowProgress).mockResolvedValue({
      showId: 'shogun-show',
      seasons: [{ seasonNumber: 1, watchedCount: 1, totalCount: 2, watchedEpisodeIds: ['e1'] }],
      rewatch: null,
    });
    renderActions({
      ...SHOGUN,
      showId: 'shogun-show',
      seasons: [
        {
          number: 1,
          episodes: [
            { id: 'e1', seasonNumber: 1, number: 1, title: 'Анджін', airDate: '2024-02-27' },
            {
              id: 'e2',
              seasonNumber: 1,
              number: 2,
              title: 'Слуги двох господарів',
              airDate: '2024-02-27',
            },
          ],
        },
      ],
    });

    expect(await screen.findByRole('heading', { name: 'Сезон 1' })).toBeInTheDocument();
    expect(screen.getByText('Слуги двох господарів')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'Позначити переглянутою: Слуги двох господарів' }),
    ).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Хочу подивитись' })).not.toBeInTheDocument();
  });

  describe('for a show the viewer has finished', () => {
    const EPISODE = {
      id: 'e1',
      seasonNumber: 1,
      number: 1,
      title: 'Анджін',
      airDate: '2024-02-27',
    };
    const TRACKED_SHOGUN: ActionMedia = {
      ...SHOGUN,
      showId: 'shogun-show',
      seasons: [{ number: 1, episodes: [EPISODE] }],
    };

    const FINISHED = {
      mediaItemId: 'shogun-id',
      rating: null,
      state: 'completed',
    } as UserMediaState;

    function finishedShow(watchedEpisodeIds: string[]) {
      jest.mocked(useAuth).mockReturnValue({
        isAuthenticated: true,
        isLoading: false,
        user: { id: 'user-1' },
      } as ReturnType<typeof useAuth>);
      jest
        .mocked(libraryApi.getSaveStatuses)
        .mockImplementation(async () => ({ 'shogun-id': saved }));
      jest.mocked(libraryApi.getMediaState).mockResolvedValue(FINISHED);
      jest.mocked(episodeProgressApi.getShowProgress).mockResolvedValue({
        showId: 'shogun-show',
        seasons: [
          {
            seasonNumber: 1,
            watchedCount: watchedEpisodeIds.length,
            totalCount: 1,
            watchedEpisodeIds,
          },
        ],
        rewatch: null,
      });
    }

    async function findMark(state: 'shown' | 'hidden') {
      const mark = await screen.findByText('Передивитись потім');
      const hidden = String(state === 'hidden');
      await waitFor(() =>
        expect(mark.closest('[aria-hidden]')).toHaveAttribute('aria-hidden', hidden),
      );
    }

    async function openMore() {
      fireEvent.click(screen.getByRole('button', { name: /Сьоґун/ }));
      await screen.findByRole('menu');
    }

    it('saves it to watch again from the menu and shows the mark on the card', async () => {
      finishedShow(['e1']);
      renderActions(TRACKED_SHOGUN);
      expect(await screen.findByRole('heading', { name: 'Сезон 1' })).toBeInTheDocument();
      expect(screen.queryByText('Передивитись потім')).not.toBeInTheDocument();

      await openMore();
      fireEvent.click(screen.getByRole('menuitem', { name: 'Передивитись потім' }));

      await findMark('shown');
      expect(libraryApi.save).toHaveBeenCalledWith('shogun-id', 'for_later');
    });

    it('lets go of it from the menu', async () => {
      saved = FOR_LATER;
      finishedShow(['e1']);
      renderActions(TRACKED_SHOGUN);
      await findMark('shown');

      await openMore();
      fireEvent.click(screen.getByRole('menuitem', { name: 'Прибрати з «Хочу подивитись»' }));

      await findMark('hidden');
      expect(libraryApi.unsave).toHaveBeenCalledWith('shogun-id', 'for_later');
    });

    it.each([
      ['with episodes', TRACKED_SHOGUN],
      ['without episodes', SHOGUN],
    ])('claims nothing about a show %s until its state is here', async (_case, show) => {
      finishedShow([]);
      let answer = (_state: UserMediaState) => {};
      jest.mocked(libraryApi.getMediaState).mockReturnValue(
        new Promise((resolve) => {
          answer = resolve;
        }),
      );
      renderActions(show);
      await act(async () => {
        await new Promise((resolve) => setTimeout(resolve, 50));
      });
      expect(screen.queryByRole('heading', { name: 'Ще не дивитесь?' })).not.toBeInTheDocument();

      await act(async () => answer(FINISHED));

      expect(
        await screen.findByRole('heading', { name: 'Серіал переглянуто' }),
      ).toBeInTheDocument();
    });

    it('says it is watched when no episode was ever marked', async () => {
      finishedShow([]);
      renderActions(TRACKED_SHOGUN);

      expect(
        await screen.findByRole('heading', { name: 'Серіал переглянуто' }),
      ).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Передивитись потім' })).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: 'Хочу подивитись' })).not.toBeInTheDocument();
    });
  });
});

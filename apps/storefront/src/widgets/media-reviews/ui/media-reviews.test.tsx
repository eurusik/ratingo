import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import { ApiError, ErrorCode } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import {
  libraryApi,
  reviewsApi,
  type ReactionState,
  type Review,
  type ReviewPage,
  usersApi,
  type UserCard,
  type UserMediaState,
} from '@/shared/api';
import { closeAuth, useAuthRequest } from '@/shared/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { reportedReviews } from '../model/review-visibility';
import { MediaReviews } from './media-reviews';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/shared/api', () => ({
  libraryApi: { getMediaState: jest.fn(), getRatings: jest.fn() },
  usersApi: { getCard: jest.fn() },
  reviewsApi: {
    listForMedia: jest.fn(),
    getMine: jest.fn(),
    create: jest.fn(),
    report: jest.fn(),
    react: jest.fn(),
    unreact: jest.fn(),
    listReactors: jest.fn(),
  },
}));

const DUNE = { mediaItemId: 'dune-id', type: 'movie' as const, slug: 'dune-2', title: 'Дюна' };

const NO_REACTIONS = { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 0, think: 0 };

const hearted = (heart: number): Partial<Review> => ({
  reactions: { ...NO_REACTIONS, heart },
  reactorsCount: heart,
  myReactions: ['heart'],
});

const FINALE_SPOILER: Partial<Review> = {
  hasSpoiler: true,
  spoiler: { kind: 'finished', season: null, episode: null },
};

function reviewBy(username: string, extra: Partial<Review> = {}): Review {
  return {
    id: `${username}-review`,
    mediaItemId: DUNE.mediaItemId,
    content: `Відгук від ${username}`,
    rating: 90,
    hasSpoiler: false,
    likesCount: 4,
    dislikesCount: 0,
    repliesCount: 0,
    reactions: { ...NO_REACTIONS, heart: 4 },
    reactorsCount: 4,
    myReactions: [],
    threadMuted: false,
    authorProgress: null,
    spoiler: null,
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
    author: {
      id: `${username}-id`,
      username,
      avatarUrl: null,
      showRatings: true,
      isProfilePublic: true,
    },
    currentUserVote: null,
    ...extra,
  };
}

function signIn(userId: string | null) {
  jest.mocked(useAuth).mockReturnValue({
    isAuthenticated: userId !== null,
    isLoading: false,
    user: userId ? { id: userId } : null,
  } as ReturnType<typeof useAuth>);
}

function AuthRequestProbe() {
  return useAuthRequest() ? <p>auth requested</p> : null;
}

function renderReviews(initialPage: ReviewPage | null = null) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <MediaReviews
          media={DUNE}
          community={{ averageScore: 8.1, ratingCount: 214 }}
          initialPage={initialPage}
        />
        <AuthRequestProbe />
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

function watched(progressHere: UserCard['progressHere']) {
  jest.mocked(usersApi.getCard).mockResolvedValue({ progressHere } as UserCard);
}

function listing(reviews: Review[], total = reviews.length) {
  jest.mocked(reviewsApi.listForMedia).mockResolvedValue({ reviews, total });
}

describe('MediaReviews', () => {
  beforeEach(() => {
    jest.mocked(reviewsApi.getMine).mockResolvedValue(null);
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(null);
    watched(null);
  });

  afterEach(() => {
    act(() => closeAuth());
    jest.clearAllMocks();
  });

  it('shows the top reviews and links to the full list', async () => {
    signIn(null);
    listing([reviewBy('olya'), reviewBy('max'), reviewBy('andrii')], 128);
    renderReviews();

    expect(await screen.findByRole('article', { name: 'Відгук olya' })).toBeInTheDocument();
    expect(screen.getAllByRole('article')).toHaveLength(3);
    expect(screen.getByRole('link', { name: 'Усі 128 відгуків' })).toHaveAttribute(
      'href',
      '/movies/dune-2/reviews',
    );
    expect(screen.getByText('Дивився? Розкажи, як тобі')).toBeInTheDocument();
  });

  it('shows the reviews rendered on the server without asking again', async () => {
    signIn(null);
    renderReviews({ reviews: [reviewBy('olya')], total: 1 });

    expect(screen.getByRole('article', { name: 'Відгук olya' })).toBeInTheDocument();
    await screen.findByText('Дивився? Розкажи, як тобі');
    expect(reviewsApi.listForMedia).not.toHaveBeenCalled();
  });

  it('keeps the server reviews on screen while a signed-in viewer’s reactions load', async () => {
    signIn('me');
    listing([reviewBy('olya', hearted(5))]);
    renderReviews({ reviews: [reviewBy('olya')], total: 1 });

    expect(screen.getByRole('button', { name: 'Подобається, 4' })).toBeInTheDocument();
    expect(await screen.findByRole('button', { name: 'Подобається, 5' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
  });

  it('hides a spoiler until the reader asks for it', async () => {
    signIn(null);
    listing([reviewBy('max', { ...FINALE_SPOILER, content: 'Пол стає імператором' })]);
    renderReviews();

    const card = await screen.findByRole('article', { name: 'Відгук max' });
    fireEvent.click(within(card).getByRole('button', { name: 'Спойлер до фільму. Показати' }));

    expect(within(card).getByText('Пол стає імператором')).toBeVisible();
    expect(within(card).queryByRole('button', { name: 'Спойлер до фільму. Показати' })).toBeNull();
  });

  it('uncovers a spoiler once we know the viewer has seen the movie', async () => {
    signIn('me');
    watched({ kind: 'movie', season: null, episode: null, finished: true });
    const spoiler = reviewBy('max', { ...FINALE_SPOILER, content: 'Пол стає імператором' });
    listing([spoiler]);
    renderReviews({ reviews: [spoiler], total: 1 });

    const card = screen.getByRole('article', { name: 'Відгук max' });
    expect(
      within(card).getByRole('button', { name: 'Спойлер до фільму. Показати' }),
    ).toBeInTheDocument();
    await waitFor(() =>
      expect(within(card).queryByRole('button', { name: /Спойлер/ })).not.toBeInTheDocument(),
    );
    expect(usersApi.getCard).toHaveBeenCalledWith('me', DUNE.mediaItemId);
  });

  it('asks a guest to sign in before writing the first review', async () => {
    signIn(null);
    listing([]);
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Написати відгук' }));

    expect(await screen.findByText('auth requested')).toBeInTheDocument();
  });

  it('invites a viewer who rated the movie to add a few words and publishes with that rating', async () => {
    signIn('me');
    listing([reviewBy('olya')]);
    jest
      .mocked(libraryApi.getMediaState)
      .mockResolvedValue({ mediaItemId: DUNE.mediaItemId, rating: 75 } as UserMediaState);
    jest.mocked(reviewsApi.create).mockResolvedValue({} as never);
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: /Твоя оцінка:\s+7,5/ }));
    const text = await screen.findByRole('textbox', { name: 'Текст відгуку' });
    fireEvent.change(text, { target: { value: 'Звук — окремий персонаж' } });
    fireEvent.click(screen.getByRole('button', { name: 'Опублікувати' }));

    await waitFor(() =>
      expect(reviewsApi.create).toHaveBeenCalledWith('dune-id', 'movie', {
        content: 'Звук — окремий персонаж',
        rating: 75,
        hasSpoiler: false,
      }),
    );
  });

  async function openComposerWithRating() {
    signIn('me');
    listing([reviewBy('olya')]);
    jest
      .mocked(libraryApi.getMediaState)
      .mockResolvedValue({ mediaItemId: DUNE.mediaItemId, rating: 75 } as UserMediaState);
    jest.mocked(reviewsApi.create).mockResolvedValue({} as never);
    renderReviews();
    fireEvent.click(await screen.findByRole('button', { name: /Твоя оцінка:\s+7,5/ }));
    return screen.findByRole('textbox', { name: 'Текст відгуку' });
  }

  it('puts the cursor in the review field as soon as the sheet opens', async () => {
    const text = await openComposerWithRating();

    await waitFor(() => expect(text).toHaveFocus());
  });

  it('continues an edited review from the end of its text', async () => {
    signIn('mine-id');
    const mine = reviewBy('mine', { content: 'Звук — окремий персонаж' });
    listing([mine]);
    jest.mocked(reviewsApi.getMine).mockResolvedValue(mine);
    renderReviews();

    const card = await screen.findByRole('article', { name: 'Відгук mine' });
    fireEvent.click(within(card).getByRole('button', { name: 'Редагувати' }));
    const text = await screen.findByRole<HTMLTextAreaElement>('textbox', { name: 'Текст відгуку' });

    await waitFor(() => expect(text).toHaveFocus());
    expect(text.selectionStart).toBe('Звук — окремий персонаж'.length);
  });

  it('marks a review as a spoiler with the switch under the field', async () => {
    const text = await openComposerWithRating();
    fireEvent.change(text, { target: { value: 'Пол стає імператором' } });
    const spoiler = screen.getByRole('switch', { name: 'Є спойлери' });

    expect(spoiler).not.toBeChecked();
    expect(spoiler).toHaveAccessibleDescription('Текст сховаємо, доки не натиснуть «Показати»');

    const control = spoiler.closest('label')?.querySelector('[data-slot="switch-control"]');
    expect(control).toBeInTheDocument();
    fireEvent.mouseDown(control!, { button: 0, detail: 1 });
    fireEvent.mouseUp(control!, { button: 0, detail: 1 });
    fireEvent.click(control!, { button: 0, detail: 1 });

    expect(spoiler).toBeChecked();
    fireEvent.click(screen.getByRole('button', { name: 'Опублікувати' }));
    await waitFor(() =>
      expect(reviewsApi.create).toHaveBeenCalledWith('dune-id', 'movie', {
        content: 'Пол стає імператором',
        rating: 75,
        hasSpoiler: true,
      }),
    );
  });

  it('shows the length counter only once the text nears the limit', async () => {
    const text = await openComposerWithRating();

    fireEvent.change(text, { target: { value: 'а'.repeat(899) } });
    expect(screen.queryByText('899 / 1000')).toBeNull();

    fireEvent.change(text, { target: { value: 'а'.repeat(900) } });
    expect(screen.getByText('900 / 1000')).toBeInTheDocument();
    expect(screen.getByText('Лишилося небагато: максимум 1000 символів')).toBeInTheDocument();

    fireEvent.change(text, { target: { value: 'а'.repeat(1000) } });
    expect(screen.getByText('Це максимум — 1000 символів')).toBeInTheDocument();
  });

  it('keeps the typed text when the viewer chooses to keep writing', async () => {
    const text = await openComposerWithRating();
    fireEvent.change(text, { target: { value: 'Звук — окремий персонаж' } });

    fireEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Скинути відгук?' });
    await waitFor(() =>
      expect(within(confirm).getByRole('button', { name: 'Писати далі' })).toHaveFocus(),
    );
    fireEvent.click(within(confirm).getByRole('button', { name: 'Писати далі' }));

    await waitFor(() =>
      expect(screen.queryByRole('alertdialog', { name: 'Скинути відгук?' })).toBeNull(),
    );
    expect(screen.getByRole('textbox', { name: 'Текст відгуку' })).toHaveValue(
      'Звук — окремий персонаж',
    );
  });

  it('closes the sheet without publishing once the viewer discards the text', async () => {
    const text = await openComposerWithRating();
    fireEvent.change(text, { target: { value: 'Звук — окремий персонаж' } });

    fireEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
    const confirm = await screen.findByRole('alertdialog', { name: 'Скинути відгук?' });
    fireEvent.click(within(confirm).getByRole('button', { name: 'Скинути' }));

    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Текст відгуку' })).toBeNull(),
    );
    expect(reviewsApi.create).not.toHaveBeenCalled();
  });

  it('closes the sheet at once when nothing was written', async () => {
    await openComposerWithRating();

    fireEvent.click(screen.getByRole('button', { name: 'Скасувати' }));

    await waitFor(() =>
      expect(screen.queryByRole('textbox', { name: 'Текст відгуку' })).toBeNull(),
    );
    expect(screen.queryByRole('alertdialog', { name: 'Скинути відгук?' })).toBeNull();
  });

  describe('on desktop', () => {
    const phoneMatchMedia = window.matchMedia;

    beforeEach(() => {
      window.matchMedia = (query: string) =>
        ({ ...phoneMatchMedia(query), matches: true }) as MediaQueryList;
    });

    afterEach(() => {
      window.matchMedia = phoneMatchMedia;
    });

    it('clears the text and spoiler mark on discard but keeps the rating', async () => {
      signIn('me');
      listing([reviewBy('olya')]);
      jest
        .mocked(libraryApi.getMediaState)
        .mockResolvedValue({ mediaItemId: DUNE.mediaItemId, rating: 75 } as UserMediaState);
      renderReviews();

      const text = await screen.findByRole('textbox', { name: 'Текст відгуку' });
      fireEvent.change(text, { target: { value: 'Звук — окремий персонаж' } });
      fireEvent.click(screen.getByRole('switch', { name: 'Є спойлери' }));
      fireEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
      const confirm = await screen.findByRole('alertdialog', { name: 'Скинути відгук?' });
      fireEvent.click(within(confirm).getByRole('button', { name: 'Скинути' }));

      await waitFor(() => expect(text).toHaveValue(''));
      expect(screen.getByRole('switch', { name: 'Є спойлери' })).not.toBeChecked();
      expect(screen.getByRole('radio', { name: 'Сподобалось 7,5' })).toBeChecked();
      expect(reviewsApi.create).not.toHaveBeenCalled();
    });
  });

  it('puts the viewer’s own review first without a way to react to it', async () => {
    signIn('mine-id');
    const mine = reviewBy('mine');
    listing([reviewBy('olya'), mine]);
    jest.mocked(reviewsApi.getMine).mockResolvedValue(mine);
    renderReviews();

    await screen.findByRole('article', { name: 'Відгук mine' });
    const [first] = screen.getAllByRole('article');
    expect(within(first!).getByText('ти')).toBeInTheDocument();
    expect(within(first!).getByRole('button', { name: 'Редагувати' })).toBeInTheDocument();
    expect(within(first!).queryByRole('button', { name: 'Додати реакцію' })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('keeps three cards and the link to all reviews once the author’s own review is known', async () => {
    signIn('mine-id');
    const mine = reviewBy('mine');
    listing([reviewBy('olya'), mine, reviewBy('max'), reviewBy('andrii')], 4);
    renderReviews({
      reviews: [reviewBy('olya'), mine, reviewBy('max'), reviewBy('andrii')],
      total: 4,
    });

    await waitFor(() =>
      expect(screen.getAllByRole('article').map((card) => card.getAttribute('aria-label'))).toEqual(
        ['Відгук mine', 'Відгук olya', 'Відгук max'],
      ),
    );
    expect(screen.getByRole('link', { name: 'Усі 4 відгуки' })).toBeInTheDocument();
    expect(reviewsApi.getMine).not.toHaveBeenCalled();
  });

  it('counts a reaction at once and keeps what the server confirms', async () => {
    signIn('me');
    listing([reviewBy('olya')]);
    let confirm = (_state: ReactionState) => {};
    jest.mocked(reviewsApi.react).mockReturnValue(new Promise((resolve) => (confirm = resolve)));
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Подобається, 4' }));

    expect(await screen.findByRole('button', { name: 'Подобається, 5' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    act(() =>
      confirm({
        reactions: { ...NO_REACTIONS, heart: 7 },
        reactorsCount: 7,
        myReactions: ['heart'],
      }),
    );
    expect(await screen.findByRole('button', { name: 'Подобається, 7' })).toBeInTheDocument();
    expect(reviewsApi.react).toHaveBeenCalledWith({ type: 'review', id: 'olya-review' }, 'heart');
    expect(reviewsApi.listForMedia).toHaveBeenCalledTimes(1);
  });

  it('adds a kind nobody used from the picker', async () => {
    signIn('me');
    listing([reviewBy('olya')]);
    jest.mocked(reviewsApi.react).mockReturnValue(new Promise(() => {}));
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Додати реакцію' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Вогонь' }));

    expect(await screen.findByRole('button', { name: 'Вогонь, 1' })).toBeInTheDocument();
  });

  it('takes back only the reaction that failed', async () => {
    signIn('me');
    listing([reviewBy('olya', { reactions: { ...NO_REACTIONS, heart: 4, fire: 2 } })]);
    let failHeart = (_error: Error) => {};
    jest.mocked(reviewsApi.react).mockImplementation((_target, reaction) =>
      reaction === 'heart'
        ? new Promise((_resolve, reject) => (failHeart = reject))
        : Promise.resolve({
            reactions: { ...NO_REACTIONS, heart: 4, fire: 3 },
            reactorsCount: 5,
            myReactions: ['fire'],
          }),
    );
    jest.spyOn(console, 'error').mockImplementation(() => {});
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Подобається, 4' }));
    await screen.findByRole('button', { name: 'Подобається, 5' });
    fireEvent.click(screen.getByRole('button', { name: 'Вогонь, 2' }));
    await screen.findByRole('button', { name: 'Вогонь, 3' });
    act(() => failHeart(new ApiError(ErrorCode.RATE_LIMITED, 429, 'slow down')));

    expect(await screen.findByRole('button', { name: 'Подобається, 4' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Вогонь, 3' })).toBeInTheDocument();
    expect(
      await screen.findByText('Забагато реакцій поспіль, спробуй за хвилину'),
    ).toBeInTheDocument();
    jest.mocked(console.error).mockRestore();
  });

  it('asks a guest to sign in before reacting', async () => {
    signIn(null);
    listing([reviewBy('olya')]);
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Подобається, 4' }));

    expect(await screen.findByText('auth requested')).toBeInTheDocument();
    expect(reviewsApi.react).not.toHaveBeenCalled();
  });

  it('shows the author who reacted instead of reacting to their own review', async () => {
    signIn('mine-id');
    listing([reviewBy('mine')]);
    jest.mocked(reviewsApi.listReactors).mockResolvedValue({
      counts: { ...NO_REACTIONS, heart: 4 },
      hiddenCount: 1,
      data: [
        {
          user: { id: 'olya-id', username: 'olya', avatarUrl: null },
          reactions: ['heart'],
          reactedAt: '2026-11-10T10:00:00.000Z',
        },
      ],
      nextCursor: null,
    });
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Подобається, 4, хто відреагував' }));

    const dialog = await screen.findByRole('dialog', { name: 'Хто відреагував' });
    expect(await within(dialog).findByText('olya')).toBeInTheDocument();
    expect(within(dialog).getByText('І ще 1 людина з прихованим профілем')).toBeInTheDocument();
    expect(reviewsApi.listReactors).toHaveBeenCalledWith(
      { type: 'review', id: 'mine-review' },
      { reaction: 'heart', cursor: null },
    );
    expect(reviewsApi.react).not.toHaveBeenCalled();
  });

  it('collapses a review for the viewer after reporting it', async () => {
    signIn('me');
    listing([reviewBy('troll')]);
    jest.mocked(reviewsApi.report).mockResolvedValue({} as never);
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Ще дії з відгуком troll' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Поскаржитись' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Надіслати скаргу' }));
    expect(await screen.findByText('Вибери причину, щоб ми знали, що перевірити')).toHaveAttribute(
      'role',
      'alert',
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Спам або реклама' }));
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати скаргу' }));

    await waitFor(() =>
      expect(reviewsApi.report).toHaveBeenCalledWith('troll-review', 'spam', undefined),
    );
    expect(await screen.findByText('Скаргу на відгук troll надіслано')).toBeInTheDocument();
    act(() => reportedReviews.remove('troll-review'));
  });
});

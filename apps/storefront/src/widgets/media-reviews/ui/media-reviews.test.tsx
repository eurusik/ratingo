import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { EPISODE_PROGRESS_QUERY_KEY } from '@/entities/episode';
import {
  catalogApi,
  type MovieDetails,
  libraryApi,
  reviewsApi,
  usersApi,
  type UserMediaState,
} from '@/shared/api';
import { closeAuth } from '@/shared/auth';
import { reportedReviews } from '../model/review-visibility';
import {
  DUNE,
  FINALE_SPOILER,
  hearted,
  listing,
  renderReviews,
  reviewBy,
  signIn,
  watched,
} from './media-reviews.fixtures';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  catalogApi: { getMovieBySlug: jest.fn() },
  libraryApi: { getMediaState: jest.fn(), getViewerMarks: jest.fn() },
  usersApi: { getCard: jest.fn() },
  reviewsApi: {
    listForMedia: jest.fn(),
    getMine: jest.fn(),
    findById: jest.fn(),
    listReplies: jest.fn(),
    create: jest.fn(),
    report: jest.fn(),
    react: jest.fn(),
    unreact: jest.fn(),
    listReactors: jest.fn(),
  },
}));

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
    expect(screen.getByText('Уже подивились? Розкажіть, як вам')).toBeInTheDocument();
  });

  it('shows the reviews rendered on the server without asking again', async () => {
    signIn(null);
    renderReviews({ reviews: [reviewBy('olya')], total: 1 });

    expect(screen.getByRole('article', { name: 'Відгук olya' })).toBeInTheDocument();
    await screen.findByText('Уже подивились? Розкажіть, як вам');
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

  it('uncovers a spoiler when the viewer marks more as watched on the same page', async () => {
    signIn('me');
    listing([reviewBy('max', FINALE_SPOILER)]);
    const queryClient = renderReviews();
    await screen.findByRole('button', { name: 'Спойлер до фільму. Показати' });
    await waitFor(() => expect(usersApi.getCard).toHaveBeenCalled());

    watched({ kind: 'movie', season: null, episode: null, finished: true });
    act(() => void queryClient.invalidateQueries({ queryKey: EPISODE_PROGRESS_QUERY_KEY }));

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Спойлер/ })).not.toBeInTheDocument(),
    );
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

    fireEvent.click(await screen.findByRole('button', { name: /Ваша оцінка:\s+7,5/ }));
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
    fireEvent.click(await screen.findByRole('button', { name: /Ваша оцінка:\s+7,5/ }));
    return screen.findByRole('textbox', { name: 'Текст відгуку' });
  }

  it('shows the fresh community score after publishing', async () => {
    const text = await openComposerWithRating();
    jest.mocked(catalogApi.getMovieBySlug).mockResolvedValue({
      stats: { communityAverageRating: 80, communityRatingCount: 215 },
    } as MovieDetails);
    expect(screen.getByText('· 214 оцінок')).toBeInTheDocument();

    fireEvent.change(text, { target: { value: 'Звук — окремий персонаж' } });
    fireEvent.click(screen.getByRole('button', { name: 'Опублікувати' }));

    expect(await screen.findByText('· 215 оцінок')).toBeInTheDocument();
  });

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
    expect(screen.getByText('Залишилося небагато: максимум 1000 символів')).toBeInTheDocument();

    fireEvent.change(text, { target: { value: 'а'.repeat(1000) } });
    expect(screen.getByText('Це максимум: 1000 символів')).toBeInTheDocument();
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
    expect(within(first!).getByText('ви')).toBeInTheDocument();
    expect(within(first!).getByRole('button', { name: 'Редагувати' })).toBeInTheDocument();
    expect(within(first!).queryByRole('button', { name: 'Додати реакцію' })).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(2);
  });

  it('offers replies on the viewer’s own review only once somebody answered', async () => {
    signIn('me-id');
    listing([reviewBy('me', { repliesCount: 0 }), reviewBy('marta', { repliesCount: 0 })]);
    renderReviews();

    const own = await screen.findByRole('article', { name: 'Відгук me' });
    const other = screen.getByRole('article', { name: 'Відгук marta' });

    expect(within(own).queryByRole('button', { name: 'Відповісти' })).not.toBeInTheDocument();
    expect(within(other).getByRole('button', { name: 'Відповісти' })).toBeVisible();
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

  it('collapses a review for the viewer after reporting it', async () => {
    signIn('me');
    listing([reviewBy('troll')]);
    jest.mocked(reviewsApi.report).mockResolvedValue({} as never);
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Ще дії з відгуком troll' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Поскаржитись' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Надіслати скаргу' }));
    expect(
      await screen.findByText('Виберіть причину, щоб ми знали, що перевірити'),
    ).toHaveAttribute('role', 'alert');

    fireEvent.click(screen.getByRole('radio', { name: 'Спам або реклама' }));
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати скаргу' }));

    await waitFor(() =>
      expect(reviewsApi.report).toHaveBeenCalledWith('troll-review', 'spam', undefined),
    );
    expect(await screen.findByText('Скаргу на відгук troll надіслано')).toBeInTheDocument();
    act(() => reportedReviews.remove('troll-review'));
  });
});

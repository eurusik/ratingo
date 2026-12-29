import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { ApiError, ErrorCode } from '@ratingo/web-core/api';
import { libraryApi, reviewsApi, type ReactionState } from '@/shared/api';
import { closeAuth, rememberPendingIntent, takePendingIntent } from '@/shared/auth';
import {
  DUNE,
  NO_REACTIONS,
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

describe('reactions on a review', () => {
  beforeEach(() => {
    jest.mocked(reviewsApi.getMine).mockResolvedValue(null);
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(null);
    watched(null);
  });

  afterEach(() => {
    act(() => closeAuth());
    jest.clearAllMocks();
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
      await screen.findByText('Забагато реакцій поспіль. Спробуйте за хвилину.'),
    ).toBeInTheDocument();
    jest.mocked(console.error).mockRestore();
  });

  it('returns to what the server knew when both taps on one reaction fail', async () => {
    signIn('me');
    listing([reviewBy('olya')]);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    let failFirst = () => {};
    jest
      .mocked(reviewsApi.react)
      .mockReturnValue(
        new Promise((_resolve, reject) => (failFirst = () => reject(new Error('offline')))),
      );
    jest.mocked(reviewsApi.unreact).mockRejectedValue(new Error('offline'));
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Подобається, 4' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Подобається, 5' }));
    await screen.findByRole('button', { name: 'Подобається, 4' });
    act(() => failFirst());

    await waitFor(() => expect(reviewsApi.unreact).toHaveBeenCalled());
    const chip = await screen.findByRole('button', { name: 'Подобається, 4' });
    await waitFor(() => expect(chip).toHaveAttribute('aria-pressed', 'false'));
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

  it('leaves the reaction a guest asked for once they come back signed in', async () => {
    rememberPendingIntent({
      kind: 'react',
      title: '🔥',
      mediaItemId: DUNE.mediaItemId,
      reviewId: 'olya-review',
      replyId: null,
      reaction: 'fire',
    });
    signIn('me');
    listing([reviewBy('olya')]);
    jest.mocked(reviewsApi.react).mockResolvedValue({} as ReactionState);
    renderReviews();

    await waitFor(() =>
      expect(reviewsApi.react).toHaveBeenCalledWith({ type: 'review', id: 'olya-review' }, 'fire'),
    );
    expect(takePendingIntent('react')).toBeNull();
  });

  it('brings the first reaction back when taking it away fails', async () => {
    signIn('me');
    listing([reviewBy('olya', { reactions: NO_REACTIONS, reactorsCount: 0 })]);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    let confirm = (_state: ReactionState) => {};
    jest.mocked(reviewsApi.react).mockReturnValue(new Promise((resolve) => (confirm = resolve)));
    jest.mocked(reviewsApi.unreact).mockRejectedValue(new Error('offline'));
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Додати реакцію' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Вогонь' }));
    fireEvent.click(await screen.findByRole('button', { name: 'Вогонь, 1' }));
    await waitFor(() => expect(screen.queryByRole('button', { name: 'Вогонь, 1' })).toBeNull());
    await act(async () =>
      confirm({
        reactions: { ...NO_REACTIONS, fire: 1 },
        reactorsCount: 1,
        myReactions: ['fire'],
      }),
    );

    expect(await screen.findByRole('button', { name: 'Вогонь, 1' })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    jest.mocked(console.error).mockRestore();
  });
});

import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { toast } from '@heroui/react';
import { libraryApi, reviewsApi, type ReviewReply } from '@/shared/api';
import { rememberPendingIntent } from '@/shared/auth';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import {
  DUNE,
  FINALE_SPOILER,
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
    createReply: jest.fn(),
    react: jest.fn(),
    mute: jest.fn(),
    unmute: jest.fn(),
  },
}));

const GONE = 'Це обговорення видалили';
const originalMatchMedia = window.matchMedia;

function replyBy(username: string, extra: Partial<ReviewReply> = {}): ReviewReply {
  return {
    id: `${username}-reply`,
    reviewId: 'max-review',
    parentReplyId: null,
    replyToUsername: null,
    content: `Думка ${username}`,
    author: { id: `${username}-id`, username, avatarUrl: null, isProfilePublic: true },
    hasSpoiler: false,
    isDeleted: false,
    reactions: { ...NO_REACTIONS, heart: 1 },
    reactorsCount: 1,
    myReactions: [],
    authorProgress: null,
    spoiler: null,
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
    ...extra,
  } as ReviewReply;
}

function onDesktop() {
  window.matchMedia = ((query: string) => ({
    ...originalMatchMedia(query),
    matches: query === DESKTOP_MEDIA_QUERY,
  })) as typeof window.matchMedia;
}

const max = reviewBy('max', { repliesCount: 1 });

describe('thread links', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
    signIn('me');
    watched(null);
    listing([reviewBy('olya')]);
    jest.mocked(reviewsApi.getMine).mockResolvedValue(null);
    jest.mocked(libraryApi.getMediaState).mockResolvedValue(null);
    jest.mocked(reviewsApi.findById).mockResolvedValue(max);
    jest.mocked(reviewsApi.listReplies).mockResolvedValue([replyBy('oleh')]);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    window.location.hash = '#thread=max-review';
  });

  afterEach(() => {
    window.matchMedia = originalMatchMedia;
    window.location.hash = '';
    jest.mocked(console.error).mockRestore();
    jest.resetAllMocks();
  });

  it('opens the thread even for a review outside the list', async () => {
    renderReviews();

    expect(await screen.findByRole('dialog', { name: 'Відповіді 1' })).toBeInTheDocument();
    expect(reviewsApi.findById).toHaveBeenCalledWith('max-review');
  });

  it('loads the replies during the page transition and opens the thread after it', async () => {
    const root = document.documentElement;
    root.setAttribute('data-nav-transition', 'nav-forward');
    renderReviews();

    await waitFor(() => expect(reviewsApi.listReplies).toHaveBeenCalledWith('max-review'));
    await screen.findByText('max');
    expect(screen.queryByRole('dialog')).toBeNull();

    root.removeAttribute('data-nav-transition');
    expect(await screen.findByRole('dialog', { name: 'Відповіді 1' })).toBeInTheDocument();
  });

  it('starts loading the replies on touch, before the finger is lifted', async () => {
    window.location.hash = '';
    listing([max]);
    renderReviews();
    const button = await screen.findByRole('button', { name: '1 відповідь' });
    expect(reviewsApi.listReplies).not.toHaveBeenCalled();

    fireEvent.pointerDown(button, { button: 0, pointerId: 1, pointerType: 'touch' });
    fireEvent.mouseDown(button, { button: 0, detail: 1 });

    await waitFor(() => expect(reviewsApi.listReplies).toHaveBeenCalledWith('max-review'));
    expect(screen.queryByRole('dialog')).toBeNull();

    fireEvent.click(button);
    expect(await screen.findByRole('dialog', { name: 'Відповіді 1' })).toBeInTheDocument();
  });

  it('says when the linked discussion is gone', async () => {
    jest.mocked(reviewsApi.findById).mockResolvedValue(null);
    renderReviews();

    expect(await screen.findByText(GONE)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: `Відгуки про ${DUNE.title}` }));

    expect(screen.queryByText(GONE)).toBeNull();
    expect(window.location.hash).toBe('');
  });

  describe('to a reply', () => {
    const REPLY_GONE = 'Цю відповідь видалили';
    const openLink = async (replyId: string) => {
      window.location.hash = `#thread=max-review&reply=${replyId}`;
      renderReviews();
      await screen.findByText('Думка oleh');
    };

    afterEach(() => act(() => toast.clear()));

    it('stays quiet when the reply is there', async () => {
      await openLink('oleh-reply');

      expect(screen.queryByText(REPLY_GONE)).toBeNull();
    });

    it('opens the thread and says that the reply was deleted', async () => {
      await openLink('deleted-reply');

      expect(await screen.findByText(REPLY_GONE)).toBeInTheDocument();
    });
  });

  it('offers to try again when the linked discussion failed to load', async () => {
    jest.mocked(reviewsApi.findById).mockRejectedValueOnce(new Error('Failed to fetch'));
    renderReviews();

    const alert = await screen.findByText('Не вдалося завантажити відгуки');
    expect(screen.queryByText(GONE)).toBeNull();
    expect(alert).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /ще раз|Повторити/ }));

    expect(await screen.findByRole('dialog', { name: 'Відповіді 1' })).toBeInTheDocument();
  });

  it('keeps the linked review and drops the link once its thread is hidden', async () => {
    onDesktop();
    renderReviews();

    fireEvent.click(await screen.findByRole('button', { name: 'Сховати відповіді' }));

    await waitFor(() => expect(screen.queryByText('Думка oleh')).toBeNull());
    expect(screen.getByRole('article', { name: 'Відгук max' })).toBeInTheDocument();
    expect(window.location.hash).toBe('');
  });

  it('loads the replies again when a link points into the open thread', async () => {
    onDesktop();
    renderReviews();
    await screen.findByText('Думка oleh');
    jest.mocked(reviewsApi.listReplies).mockResolvedValue([replyBy('oleh'), replyBy('iryna')]);

    window.location.hash = '#thread=max-review&reply=iryna-reply';

    await waitFor(() => expect(document.activeElement).toHaveTextContent('Думка iryna'));
  });

  it('opens the field for the person a guest wanted to answer after the redirect', async () => {
    onDesktop();
    let resolveMine = (_mine: null) => {};
    jest
      .mocked(reviewsApi.getMine)
      .mockReturnValue(new Promise((resolve) => (resolveMine = resolve)));
    rememberPendingIntent({
      kind: 'reply',
      title: 'oleh',
      mediaItemId: DUNE.mediaItemId,
      reviewId: 'max-review',
      target: { replyId: 'oleh-reply', branchId: 'oleh-reply', username: 'oleh' },
    });
    renderReviews();
    await screen.findByText('Думка oleh');

    await act(async () => resolveMine(null));

    expect(await screen.findByRole('textbox', { name: 'Відповідь для oleh' })).toBeInTheDocument();
  });

  it('shows a sent reply even when a reaction interrupts loading it', async () => {
    onDesktop();
    jest.mocked(reviewsApi.createReply).mockResolvedValue({ id: 'me-reply' } as never);
    jest.mocked(reviewsApi.react).mockResolvedValue({
      reactions: { ...NO_REACTIONS, heart: 2 },
      reactorsCount: 2,
      myReactions: ['heart'],
    });
    renderReviews();
    await screen.findByText('Думка oleh');
    jest
      .mocked(reviewsApi.listReplies)
      .mockReturnValueOnce(new Promise(() => {}))
      .mockResolvedValue([replyBy('oleh'), replyBy('me')]);

    const field = screen.getByRole('textbox', { name: 'Відповідь для max' });
    fireEvent.change(field, { target: { value: 'Згоден' } });
    fireEvent.submit(field.closest('form')!);
    await waitFor(() => expect(reviewsApi.listReplies).toHaveBeenCalledTimes(2));
    fireEvent.click(screen.getByRole('button', { name: 'Подобається, 1' }));

    expect(await screen.findByText('Думка me')).toBeInTheDocument();
  });

  it('returns to what the server knew when muting and unmuting both fail', async () => {
    onDesktop();
    jest
      .mocked(reviewsApi.listReplies)
      .mockResolvedValue([replyBy('oleh', { author: { ...replyBy('oleh').author!, id: 'me' } })]);
    let failMute = () => {};
    jest
      .mocked(reviewsApi.mute)
      .mockReturnValue(
        new Promise((_resolve, reject) => (failMute = () => reject(new Error('offline')))),
      );
    jest.mocked(reviewsApi.unmute).mockRejectedValue(new Error('offline'));
    renderReviews();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Вимкнути сповіщення про обговорення' }),
    );
    fireEvent.click(
      await screen.findByRole('button', { name: 'Увімкнути сповіщення про обговорення' }),
    );
    await screen.findByRole('button', { name: 'Вимкнути сповіщення про обговорення' });
    await act(async () => failMute());

    await waitFor(() => expect(reviewsApi.unmute).toHaveBeenCalled());
    await screen.findAllByText('Не вдалося змінити сповіщення про обговорення. Спробуйте ще раз.');
    expect(
      screen.getByRole('button', { name: 'Вимкнути сповіщення про обговорення' }),
    ).toBeInTheDocument();
  });

  it('uncovers spoilers in the thread of the only review when it is the viewer’s own', async () => {
    onDesktop();
    window.location.hash = '#thread=mine-review';
    signIn('mine-id');
    const mine = reviewBy('mine', { repliesCount: 1 });
    listing([mine]);
    jest.mocked(reviewsApi.getMine).mockResolvedValue(mine);
    watched({ kind: 'movie', season: null, episode: null, finished: true });
    jest
      .mocked(reviewsApi.listReplies)
      .mockResolvedValue([replyBy('oleh', FINALE_SPOILER as Partial<ReviewReply>)]);
    renderReviews();

    const card = await screen.findByRole('article', { name: 'Відгук mine' });
    await within(card).findByText('Думка oleh');
    await waitFor(() =>
      expect(
        within(card).queryByRole('button', { name: 'Спойлер до фільму. Показати' }),
      ).toBeNull(),
    );
  });
});

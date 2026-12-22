import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import { useAuth } from '@ratingo/web-core/auth';
import { reviewsApi, type Review, type ReviewReply } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { createReplyDrafts } from '@/widgets/media-reviews/model/thread/reply-drafts';
import { ReviewsProvider, type ReviewsActions } from '../reviews-context';
import { InlineThread } from './inline-thread';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  reviewsApi: { listReplies: jest.fn(), createReply: jest.fn(), deleteReply: jest.fn() },
}));

const REVIEW = { id: 'review', author: { id: 'marta-id', username: 'marta' } } as Review;
const NO_REACTIONS = { heart: 0, laugh: 0, wow: 0, sad: 0, fire: 0, think: 0 };

function replyBy(username: string, extra: Partial<ReviewReply> = {}): ReviewReply {
  return {
    id: `${username}-reply`,
    reviewId: REVIEW.id,
    parentReplyId: null,
    replyToUsername: null,
    content: `Думка ${username}`,
    author: { id: `${username}-id`, username, avatarUrl: null, isProfilePublic: true },
    hasSpoiler: false,
    isDeleted: false,
    reactions: NO_REACTIONS,
    reactorsCount: 0,
    myReactions: [],
    authorProgress: null,
    spoiler: null,
    createdAt: '2026-11-10T10:00:00.000Z',
    updatedAt: '2026-11-10T10:00:00.000Z',
    ...extra,
  } as ReviewReply;
}

const answerBy = (username: string, extra: Partial<ReviewReply> = {}) =>
  replyBy(username, { parentReplyId: 'oleh-reply', replyToUsername: 'oleh', ...extra });

function listing(...replies: ReviewReply[]) {
  jest.mocked(reviewsApi.listReplies).mockResolvedValue(replies);
}

async function renderThread(threadFocus: ReviewsActions['threadFocus'] = null) {
  jest.mocked(useAuth).mockReturnValue({
    isAuthenticated: true,
    isLoading: false,
    user: { id: 'me-id', username: 'me' },
  } as ReturnType<typeof useAuth>);
  const actions = {
    media: { mediaItemId: 'dune-id', type: 'show', slug: 'dune', title: 'Дюна' },
    viewerId: 'me-id',
    viewerProgress: null,
    isDesktop: true,
    replyDrafts: createReplyDrafts(),
    threadFocus,
  } as ReviewsActions;
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <ReviewsProvider value={actions}>
          <InlineThread review={REVIEW} />
        </ReviewsProvider>
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return screen.findByRole('list', { name: 'Відповіді' });
}

const write = (name: string, text: string) => {
  const field = screen.getByRole('textbox', { name });
  fireEvent.change(field, { target: { value: text } });
  fireEvent.submit(field.closest('form')!);
};

describe('InlineThread', () => {
  beforeEach(() => {
    Element.prototype.scrollIntoView = jest.fn();
    listing(replyBy('oleh'), answerBy('iryna'), replyBy('denys'));
  });

  afterEach(() => jest.clearAllMocks());

  it('nests answers in the branch of the reply they belong to', async () => {
    await renderThread();

    const branch = screen.getByRole('list', { name: 'Відповіді oleh' });
    expect(within(branch).getByText('Думка iryna', { exact: false })).toHaveTextContent(
      '@oleh Думка iryna',
    );
    expect(within(branch).queryByText('Думка denys')).toBeNull();
  });

  it('keeps a deleted reply as a placeholder that takes no replies', async () => {
    listing(replyBy('oleh', { isDeleted: true, author: null, content: null }), answerBy('iryna'));
    await renderThread();

    expect(screen.getByText('Відповідь видалено')).toBeInTheDocument();
    expect(screen.getByText('iryna')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Відповісти iryna' })).toBeNull();
  });

  it('answers right under the reply and moves focus to what was sent', async () => {
    let arrive = () => {};
    jest.mocked(reviewsApi.createReply).mockImplementation(async () => {
      await new Promise<void>((resolve) => (arrive = resolve));
      listing(
        replyBy('oleh'),
        answerBy('iryna'),
        answerBy('me', { replyToUsername: 'iryna' }),
        replyBy('denys'),
      );
      return { id: 'me-reply' } as never;
    });
    await renderThread();

    fireEvent.click(screen.getByRole('button', { name: 'Відповісти iryna' }));
    write('Відповідь для iryna', 'Згоден');

    expect(await screen.findByText('Надсилається…')).toBeInTheDocument();
    act(() => arrive());
    await waitFor(() => expect(document.activeElement).toHaveTextContent('Думка me'));
    expect(reviewsApi.createReply).toHaveBeenCalledWith('review', {
      content: 'Згоден',
      hasSpoiler: false,
      parentReplyId: 'oleh-reply',
      replyToUsername: 'iryna',
    });
    expect(screen.queryByText('Надсилається…')).toBeNull();
    expect(screen.queryByRole('textbox', { name: 'Відповідь для iryna' })).toBeNull();
  });

  it('gives focus back to the reply button on Escape', async () => {
    await renderThread();
    const button = screen.getByRole('button', { name: 'Відповісти iryna' });
    act(() => button.focus());
    fireEvent.click(button);

    fireEvent.keyDown(screen.getByRole('textbox', { name: 'Відповідь для iryna' }), {
      key: 'Escape',
    });

    expect(screen.queryByRole('textbox', { name: 'Відповідь для iryna' })).toBeNull();
    expect(button).toHaveFocus();
  });

  it('keeps what was typed for one person while answering another', async () => {
    await renderThread();
    const answer = (name: string) =>
      fireEvent.click(screen.getByRole('button', { name: `Відповісти ${name}` }));
    const field = (name: string) => screen.getByRole('textbox', { name: `Відповідь для ${name}` });

    answer('iryna');
    fireEvent.change(field('iryna'), { target: { value: 'Довга думка' } });
    answer('denys');
    expect(field('denys')).toHaveValue('');
    write('Відповідь для marta', 'Окремо для авторки');
    expect(field('denys')).toBeInTheDocument();
    fireEvent.keyDown(field('denys'), { key: 'Escape' });
    answer('iryna');

    expect(field('iryna')).toHaveValue('Довга думка');
  });

  it('keeps a reply that failed to send, to retry or to drop', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(reviewsApi.createReply).mockRejectedValue(new Error('offline'));
    await renderThread();

    write('Відповідь для marta', 'Не губись');
    expect(await screen.findByText('Не надіслано')).toBeInTheDocument();
    expect(screen.getByText('Не губись')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Повторити' }));
    await waitFor(() => expect(reviewsApi.createReply).toHaveBeenCalledTimes(2));
    expect(reviewsApi.createReply).toHaveBeenLastCalledWith('review', {
      content: 'Не губись',
      hasSpoiler: false,
    });

    const failed = await screen.findByRole('alert');
    fireEvent.click(within(failed).getByRole('button', { name: 'Видалити' }));
    await waitFor(() => expect(screen.queryByText('Не губись')).toBeNull());
    jest.mocked(console.error).mockRestore();
  });

  it('hides an own reply at once and lets the viewer undo it', async () => {
    listing(replyBy('oleh'), answerBy('me'));
    await renderThread();

    fireEvent.click(screen.getByRole('button', { name: 'Видалити' }));
    expect(screen.queryByText('Думка me', { exact: false })).toBeNull();

    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));
    expect(await screen.findByText('Думка me', { exact: false })).toBeInTheDocument();
    expect(reviewsApi.deleteReply).not.toHaveBeenCalled();
  });

  it('opens at the linked reply even when it is folded away', async () => {
    const people = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i', 'j'];
    listing(...people.map((name) => replyBy(name)));
    await renderThread({ reviewId: 'review', replyId: 'g-reply', target: null });

    expect(document.activeElement).toHaveTextContent('Думка g');
    expect(screen.queryByText('Думка h')).toBeNull();
  });

  it('collapses a big thread and names who is behind the button', async () => {
    const people = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h', 'i'];
    listing(...people.map((name) => replyBy(name)));
    await renderThread();

    fireEvent.click(screen.getByRole('button', { name: 'Ще 4 відповіді від f, g та інших' }));

    expect(screen.getByText('Думка i')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Ще 4 відповіді/ })).toBeNull();
  });
});

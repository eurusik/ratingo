import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { Popover } from '@heroui/react';
import { notificationsApi, reviewsApi, type NotificationItem } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { NotificationPanel } from './notification-panel';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));
jest.mock('@/shared/api', () => ({
  notificationsApi: { list: jest.fn(), markAsRead: jest.fn(), markAllAsRead: jest.fn() },
  reviewsApi: { mute: jest.fn(), unmute: jest.fn() },
}));

type Reply = NonNullable<NotificationItem['reply']>;
type Reaction = NonNullable<NotificationItem['reaction']>;

const REPLY: Reply = {
  reviewId: 'r-1',
  replyId: 'a-1',
  reason: 'your_review',
  actor: { username: 'marta', avatarUrl: null, anonymous: false },
  othersCount: 2,
  excerpt: 'Фінал переплюнув книгу',
  hasSpoiler: false,
  firstUnreadReplyId: 'a-1',
  threadMuted: false,
};

const REACTION: Reaction = {
  reviewId: 'r-1',
  replyId: null,
  actor: { username: 'marta', avatarUrl: null, anonymous: false },
  othersCount: 0,
  reactions: ['heart'],
  excerpt: null,
  threadMuted: false,
};

let client: QueryClient;

function renderDiscussion(reply: Partial<Reply> = {}) {
  return renderRow({ trigger: 'review_reply', reply: { ...REPLY, ...reply } });
}

function renderReaction(reaction: Partial<Reaction> = {}) {
  return renderRow({ trigger: 'review_reaction', reaction: { ...REACTION, ...reaction } });
}

function renderRow(discussion: Pick<NotificationItem, 'trigger' | 'reply' | 'reaction'>) {
  const item: NotificationItem = {
    id: 'n-1',
    payload: null,
    isRead: false,
    createdAt: '2026-11-12T08:00:00.000Z',
    mediaSummary: { id: 'm-1', type: 'show', title: 'Шоґун', slug: 'shogun', poster: null },
    ...discussion,
  };
  jest
    .mocked(notificationsApi.list)
    .mockResolvedValue({
      data: [item],
      unreadCount: 1,
      latestUnreadAt: item.createdAt,
      total: 1,
      hasMore: false,
    });
  client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={client}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <Popover isOpen>
          <button type="button">trigger</button>
          <Popover.Content>
            <Popover.Dialog>
              <NotificationPanel unreadCount={1} onNavigate={jest.fn()} />
            </Popover.Dialog>
          </Popover.Content>
        </Popover>
      </I18nProvider>
    </QueryClientProvider>,
  );
  return screen.findByRole('link', { name: /Шоґун, непрочитане/ });
}

describe('discussion notifications', () => {
  afterEach(() => jest.clearAllMocks());

  it('says who replied, how many more did and what the last reply was', async () => {
    const row = await renderDiscussion();

    expect(row).toHaveTextContent('marta і ще 2 відповіли');
    expect(row).toHaveTextContent('на ваш відгук');
    expect(within(row).getByText('Фінал переплюнув книгу')).toBeInTheDocument();
    expect(row).toHaveAttribute('href', '/shows/shogun/reviews#thread=r-1&reply=a-1');
  });

  it('avoids a gendered verb for one person', async () => {
    const row = await renderDiscussion({ othersCount: 0, reason: 'your_reply' });

    expect(row).toHaveTextContent('marta відповідає');
    expect(row).toHaveTextContent('вам в обговоренні');
  });

  it('never shows the text of a spoiler', async () => {
    const row = await renderDiscussion({ excerpt: null, hasSpoiler: true });

    expect(within(row).getByText('Спойлер')).toBeInTheDocument();
  });

  it('mutes a thread from the row menu and puts it back when that fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    let fail = () => {};
    jest
      .mocked(reviewsApi.mute)
      .mockReturnValue(new Promise((_resolve, reject) => (fail = () => reject(new Error('x')))));
    const row = await renderDiscussion();

    const [menu] = screen.getAllByRole('button', { name: 'Ще дії: Шоґун' });
    fireEvent.click(menu!);
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Вимкнути сповіщення про обговорення' }),
    );

    await waitFor(() => expect(row).toHaveTextContent('Без сповіщень'));
    expect(reviewsApi.mute).toHaveBeenCalledWith('r-1');
    fail();
    await waitFor(() => expect(row).not.toHaveTextContent('Без сповіщень'));
    jest.mocked(console.error).mockRestore();
  });

  it('stays muted when an older list arrives after the tap', async () => {
    jest.mocked(reviewsApi.mute).mockResolvedValue(undefined as never);
    const row = await renderDiscussion();
    const fresh = await notificationsApi.list(5);
    let arrive = () => {};
    jest
      .mocked(notificationsApi.list)
      .mockReturnValueOnce(new Promise((resolve) => (arrive = () => resolve(fresh))))
      .mockResolvedValue({
        ...fresh,
        data: fresh.data.map((item) => ({ ...item, reply: { ...item.reply!, threadMuted: true } })),
      });
    void client.invalidateQueries();

    const [menu] = screen.getAllByRole('button', { name: 'Ще дії: Шоґун' });
    fireEvent.click(menu!);
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Вимкнути сповіщення про обговорення' }),
    );
    await waitFor(() => expect(row).toHaveTextContent('Без сповіщень'));
    await act(async () => {
      arrive();
      await new Promise((resolve) => setTimeout(resolve, 20));
    });

    expect(row).toHaveTextContent('Без сповіщень');
  });

  it('shows one reaction to a review without a quote', async () => {
    const row = await renderReaction();

    expect(row).toHaveTextContent('marta реагує');
    expect(row).toHaveTextContent('на ваш відгук');
    expect(within(row).getByRole('img', { name: 'Подобається' })).toHaveTextContent('❤️');
    expect(row).toHaveAttribute('href', '/shows/shogun/reviews#thread=r-1');
  });

  it('counts the people and quotes the reply they reacted to', async () => {
    const row = await renderReaction({
      replyId: 'a-1',
      othersCount: 2,
      reactions: ['think', 'laugh'],
      excerpt: 'А мені фінал здався затягнутим',
    });

    expect(row).toHaveTextContent('marta і ще 2 відреагували');
    expect(row).toHaveTextContent('на вашу відповідь');
    expect(within(row).getByRole('img', { name: 'Сумнівно, Смішно' })).toHaveTextContent('🤔😂');
    expect(within(row).getByText('А мені фінал здався затягнутим')).toBeInTheDocument();
  });

  it('mutes the thread from a reaction row too', async () => {
    jest.mocked(reviewsApi.mute).mockResolvedValue(undefined as never);
    const row = await renderReaction();

    const [menu] = screen.getAllByRole('button', { name: 'Ще дії: Шоґун' });
    fireEvent.click(menu!);
    fireEvent.click(
      await screen.findByRole('menuitem', { name: 'Вимкнути сповіщення про обговорення' }),
    );

    await waitFor(() => expect(row).toHaveTextContent('Без сповіщень'));
    expect(reviewsApi.mute).toHaveBeenCalledWith('r-1');
  });
});

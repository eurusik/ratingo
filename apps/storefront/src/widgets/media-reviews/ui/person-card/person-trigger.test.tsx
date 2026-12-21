import { act, fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { usersApi, type UserCard } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { ReviewsProvider, type ReviewsActions } from '../reviews-context';
import { PersonTrigger, type Person } from './person-trigger';

jest.mock('@/shared/api', () => ({ usersApi: { getCard: jest.fn() } }));

const OLEH: Person = { id: 'oleh-id', username: 'oleh', isProfilePublic: true };
const CARD: UserCard = {
  id: OLEH.id,
  username: OLEH.username,
  avatarUrl: null,
  joinedAt: '2026-03-01T00:00:00.000Z',
  tracked: { shows: 142, movies: 1 },
  progressHere: { kind: 'show', season: 2, episode: 8, finished: false },
};

function renderTrigger(person: Person, { isDesktop = true } = {}) {
  const actions = {
    media: { mediaItemId: 'dune-id', type: 'show', slug: 'dune', title: 'Дюна' },
    viewerId: 'me-id',
    isDesktop,
  } as ReviewsActions;
  render(
    <QueryClientProvider
      client={new QueryClient({ defaultOptions: { queries: { retry: false } } })}
    >
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <ReviewsProvider value={actions}>
          <PersonTrigger person={person}>{person.username}</PersonTrigger>
        </ReviewsProvider>
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('PersonTrigger', () => {
  beforeAll(() => import('./person-card-overlay'));
  beforeEach(() => jest.mocked(usersApi.getCard).mockResolvedValue(CARD));
  afterEach(() => jest.clearAllMocks());

  it('asks for nothing until someone shows interest in the person', () => {
    renderTrigger(OLEH);

    expect(usersApi.getCard).not.toHaveBeenCalled();
  });

  it.each([
    ['desktop', true],
    ['phone', false],
  ])('opens the card on press on %s', async (_viewport, isDesktop) => {
    renderTrigger(OLEH, { isDesktop });

    fireEvent.click(screen.getByRole('button', { name: 'Профіль oleh' }));

    expect(await screen.findByText('У Ratingo з березня 2026')).toBeInTheDocument();
    expect(screen.getByText('Тут зараз на 2 сезоні, 8 серії')).toBeInTheDocument();
    expect(screen.getByText('фільм')).toBeInTheDocument();
    expect(screen.getByText('Профіль скоро').closest('button')).toBeDisabled();
    expect(usersApi.getCard).toHaveBeenCalledWith('oleh-id', 'dune-id');
  });

  it('leaves out what the person hides', async () => {
    jest.mocked(usersApi.getCard).mockResolvedValue({ ...CARD, tracked: null, progressHere: null });
    renderTrigger(OLEH);

    fireEvent.click(screen.getByRole('button', { name: 'Профіль oleh' }));

    expect(await screen.findByText('У Ratingo з березня 2026')).toBeInTheDocument();
    expect(screen.queryByText('фільм')).toBeNull();
    expect(screen.queryByText(/Тут зараз/)).toBeNull();
  });

  it('closes on Escape', async () => {
    renderTrigger(OLEH);
    const name = screen.getByRole('button', { name: 'Профіль oleh' });
    fireEvent.click(name);
    await screen.findByText('У Ratingo з березня 2026');

    act(() => name.focus());
    fireEvent.keyDown(name, { key: 'Escape' });

    expect(screen.queryByText('У Ratingo з березня 2026')).toBeNull();
  });

  it('has no card for private profiles and for the viewer', () => {
    renderTrigger({ ...OLEH, username: 'Анонім', isProfilePublic: false });
    renderTrigger({ ...OLEH, id: 'me-id' });

    expect(screen.queryByRole('button')).toBeNull();
  });
});

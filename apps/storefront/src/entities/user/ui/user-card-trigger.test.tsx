import { Activity, type ComponentProps } from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { usersApi, type UserCard } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import type { UserCardOwner } from '../model/user-card-owner';
import { UserCardTrigger } from './user-card-trigger';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({ usersApi: { getCard: jest.fn() } }));

const OLEH: UserCardOwner = { id: 'oleh-id', username: 'oleh', isProfilePublic: true };
const CARD: UserCard = {
  id: OLEH.id,
  username: OLEH.username,
  avatarUrl: null,
  joinedAt: '2026-03-01T00:00:00.000Z',
  tracked: { shows: 142, movies: 1 },
  progressHere: { kind: 'show', season: 2, episode: 8, finished: false },
};

const FINE_POINTER = '(hover: hover) and (pointer: fine)';

const pointerIs = (kind: 'mouse' | 'touch') =>
  jest.spyOn(window, 'matchMedia').mockImplementation(
    (query) =>
      ({
        matches: kind === 'mouse' && query === FINE_POINTER,
        addEventListener: jest.fn(),
        removeEventListener: jest.fn(),
      }) as unknown as MediaQueryList,
  );

function moveMouse(type: 'pointerover' | 'pointerout', target: Element) {
  const event = new MouseEvent(type, { bubbles: true });
  Object.assign(event, { pointerType: 'mouse' });
  fireEvent(target, event);
}

function renderTrigger(person: UserCardOwner, mediaItemId?: string) {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const pageIn = (mode: ComponentProps<typeof Activity>['mode']) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <Activity mode={mode}>
          <UserCardTrigger person={person} mediaItemId={mediaItemId}>
            {person.username}
          </UserCardTrigger>
        </Activity>
      </I18nProvider>
    </QueryClientProvider>
  );
  const { rerender } = render(pageIn('visible'));
  return {
    leavePage: () => rerender(pageIn('hidden')),
    returnToPage: () => rerender(pageIn('visible')),
  };
}

describe('UserCardTrigger', () => {
  beforeAll(() => import('./user-card-overlay'));
  beforeEach(() => {
    pointerIs('mouse');
    jest.mocked(useAuth).mockReturnValue({ user: { id: 'me-id' } } as never);
    jest.mocked(usersApi.getCard).mockResolvedValue(CARD);
  });
  afterEach(() => {
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('asks for nothing until someone shows interest in the person', () => {
    renderTrigger(OLEH);

    expect(usersApi.getCard).not.toHaveBeenCalled();
  });

  it.each(['mouse', 'touch'] as const)('opens the card on press with a %s', async (pointer) => {
    pointerIs(pointer);
    renderTrigger(OLEH, 'dune-id');

    fireEvent.click(screen.getByRole('button', { name: 'Профіль oleh' }));

    expect(await screen.findByText('У Ratingo з березня 2026')).toBeInTheDocument();
    expect(screen.getByText('Тут зараз на 2 сезоні, 8 серії')).toBeInTheDocument();
    expect(screen.getByText('фільм')).toBeInTheDocument();
    expect(screen.getByText('Профіль скоро').closest('button')).toBeDisabled();
    expect(usersApi.getCard).toHaveBeenCalledWith('oleh-id', 'dune-id');
  });

  it('opens the card under the mouse and closes it when the mouse leaves', async () => {
    renderTrigger(OLEH);
    const name = screen.getByRole('button', { name: 'Профіль oleh' });

    moveMouse('pointerover', name);
    expect(await screen.findByText('У Ratingo з березня 2026')).toBeInTheDocument();
    expect(usersApi.getCard).toHaveBeenCalledWith('oleh-id', undefined);

    moveMouse('pointerout', name);
    await waitFor(() => expect(screen.queryByText('У Ratingo з березня 2026')).toBeNull());
  });

  it('stays closed when the reader comes back to a page left with an open card', async () => {
    const { leavePage, returnToPage } = renderTrigger(OLEH);
    moveMouse('pointerover', screen.getByRole('button', { name: 'Профіль oleh' }));
    await screen.findByText('У Ratingo з березня 2026');

    leavePage();
    returnToPage();

    await waitFor(() => expect(screen.queryByText('У Ratingo з березня 2026')).toBeNull());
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

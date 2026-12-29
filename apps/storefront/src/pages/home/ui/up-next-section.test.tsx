import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { useAuth } from '@ratingo/web-core/auth';
import { UP_NEXT_EXPECTED_CLASS } from '@/entities/episode';
import { episodeProgressApi, libraryApi, type UpNextItem } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { showUndoToast, track } from '@/shared/lib';
import { upNextItem } from '../model/up-next-item.fixture';
import { UP_NEXT_SLOT, UpNextSection } from './up-next-section';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

jest.mock('@ratingo/web-core/auth', () => ({
  ...jest.requireActual('@ratingo/web-core/auth'),
  useAuth: jest.fn(),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  episodeProgressApi: { markWatched: jest.fn(), markUnwatched: jest.fn() },
  libraryApi: {
    ...jest.requireActual('@/shared/api').libraryApi,
    getUpNext: jest.fn(),
    pause: jest.fn(),
    resume: jest.fn(),
    startRewatch: jest.fn(),
    stopRewatch: jest.fn(),
  },
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  showUndoToast: jest.fn(),
  closeUndoToast: jest.fn(),
  track: jest.fn(),
}));
jest.mock('@heroui/react', () => ({
  ...jest.requireActual('@heroui/react'),
  toast: Object.assign(jest.fn(), { danger: jest.fn(), close: jest.fn() }),
}));

const LOCK_WAIT = { timeout: 3000 };

const severance = upNextItem({
  id: 'severance',
  title: 'Розрив',
  season: 2,
  episode: 3,
  remainingAired: 4,
  isNew: true,
});
const severanceNext = upNextItem({
  id: 'severance',
  title: 'Розрив',
  season: 2,
  episode: 4,
  remainingAired: 3,
});
const tulsa = upNextItem({
  id: 'tulsa',
  title: 'Король Талси',
  season: 4,
  episode: 8,
  remainingAired: 1,
  nextAirDate: '2026-12-17T20:00:00.000Z',
});

function serve(...lists: UpNextItem[][]) {
  for (const data of lists) {
    jest.mocked(libraryApi.getUpNext).mockResolvedValueOnce({ data, total: data.length });
  }
}

function signIn(isSignedIn: boolean) {
  jest.mocked(useAuth).mockReturnValue({
    user: isSignedIn ? { id: 'user-1' } : null,
    isLoading: false,
    isAuthenticated: isSignedIn,
  } as ReturnType<typeof useAuth>);
}

function renderSection() {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  return render(<UpNextSection />, { wrapper });
}

function cardOf(title: string): HTMLElement {
  return screen.getByRole('link', { name: new RegExp(title) }).closest('li')!;
}

function lastUndoToast() {
  const calls = jest.mocked(showUndoToast).mock.calls;
  return calls[calls.length - 1]![0];
}

describe('UpNextSection', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(libraryApi.getUpNext).mockReset();
    localStorage.clear();
    jest.mocked(episodeProgressApi.markWatched).mockResolvedValue(undefined);
    jest.mocked(episodeProgressApi.markUnwatched).mockResolvedValue(undefined);
  });

  it('shows nothing to a guest', () => {
    signIn(false);
    const { container } = renderSection();
    expect(container).toBeEmptyDOMElement();
    expect(libraryApi.getUpNext).not.toHaveBeenCalled();
  });

  it('shows nothing when no show has an episode to watch and remembers that', async () => {
    signIn(true);
    serve([]);
    const { container } = renderSection();

    await waitFor(() => expect(localStorage.getItem('ratingo:up-next')).toBe('0'));
    expect(container).toBeEmptyDOMElement();
  });

  it('keeps the skeleton behind the hint class while loading', () => {
    signIn(true);
    jest.mocked(libraryApi.getUpNext).mockReturnValue(new Promise(() => undefined));
    const { container } = renderSection();

    expect(container.firstElementChild).toHaveClass('hidden');
    expect(UP_NEXT_SLOT).toContain(`[.${UP_NEXT_EXPECTED_CLASS}_&]`);
  });

  it('lists the shows with the episode code and the status, with no end tile when all fit', async () => {
    signIn(true);
    serve([severance, tulsa]);
    renderSection();

    expect(await screen.findByRole('heading', { name: 'Дивлюсь 1 нова' })).toBeInTheDocument();
    expect(within(cardOf('Розрив')).getByText('С2 Е3')).toBeInTheDocument();
    expect(within(cardOf('Король Талси')).getByText('Ще 1 серія')).toBeInTheDocument();
    expect(screen.queryByRole('link', { name: /Ще \d+ серіал/ })).not.toBeInTheDocument();
    expect(localStorage.getItem('ratingo:up-next')).toBe('1');
  });

  it('ends the rail with a tile to Моє when more shows wait than fit', async () => {
    signIn(true);
    jest.mocked(libraryApi.getUpNext).mockResolvedValueOnce({ data: [severance, tulsa], total: 6 });
    renderSection();

    const tile = await screen.findByRole('link', { name: 'Ще 4 серіали в «Дивлюсь»' });
    expect(tile).toHaveTextContent('Ще 4 серіали');
    expect(tile).toHaveAttribute('href', '/my');
    expect(screen.getByRole('list', { name: 'Дивлюсь' }).lastElementChild).toContainElement(tile);

    fireEvent.click(tile);
    expect(track).toHaveBeenCalledWith('up_next_more', { remaining: 4 });
  });

  it('locks the card so a fast second tap never marks the next episode', async () => {
    signIn(true);
    serve([severance], [severanceNext]);
    renderSection();

    const check = await screen.findByRole('button', {
      name: 'Позначити переглянутою: Розрив С2 Е3',
    });
    fireEvent.click(check);
    const locked = screen.getByRole('button', { name: 'Позначено: Розрив С2 Е3' });
    expect(locked).toBeDisabled();
    fireEvent.click(locked);

    expect(
      await screen.findByRole(
        'button',
        { name: 'Позначити переглянутою: Розрив С2 Е4' },
        LOCK_WAIT,
      ),
    ).toBeEnabled();
    expect(episodeProgressApi.markWatched).toHaveBeenCalledTimes(1);
    expect(episodeProgressApi.markWatched).toHaveBeenCalledWith('severance-s2e3');
    expect(track).toHaveBeenCalledWith('up_next_mark', {
      is_new: true,
      remaining: 4,
      outcome: 'next',
    });
  });

  it('rolls to the next episode from 620 ms while the check stays locked', async () => {
    signIn(true);
    serve([severance], [severanceNext]);
    renderSection();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Позначити переглянутою: Розрив С2 Е3' }),
    );
    const marked = screen.getByRole('button', { name: 'Позначено: Розрив С2 Е3' });
    await new Promise((resolve) => setTimeout(resolve, 300));
    expect(within(cardOf('Розрив')).getByText('С2 Е3')).toBeInTheDocument();

    await waitFor(() => expect(cardOf('Розрив')).toHaveTextContent('Ще 3 серії'), LOCK_WAIT);
    expect(marked).toBeDisabled();
    expect(screen.getByRole('button', { name: 'Позначено: Розрив С2 Е3' })).toBe(marked);

    expect(
      await screen.findByRole(
        'button',
        { name: 'Позначити переглянутою: Розрив С2 Е4' },
        LOCK_WAIT,
      ),
    ).toBeEnabled();
  });

  it('rolls the finished season in at the same moment the old status rolls out', async () => {
    signIn(true);
    const finale = upNextItem({
      id: 'tulsa',
      title: 'Король Талси',
      season: 4,
      episode: 10,
      remainingAired: 1,
      isSeasonFinale: true,
    });
    serve([finale], []);
    renderSection();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Позначити переглянутою: Король Талси С4 Е10' }),
    );

    const done = within(cardOf('Король Талси')).getByText('Сезон 4 завершено');
    const leaving = within(cardOf('Король Талси')).getByText('Ще 1 серія');
    expect(done.parentElement).toHaveStyle({ animationDelay: '620ms' });
    expect(leaving.parentElement).toHaveStyle({ animationDelay: '620ms' });
  });

  it('says caught up, names the next air date and then collapses the card', async () => {
    signIn(true);
    serve([severance, tulsa], [severance]);
    renderSection();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Позначити переглянутою: Король Талси С4 Е8' }),
    );

    const slot = cardOf('Король Талси');
    expect(within(slot).getByText('Усе переглянуто')).toBeInTheDocument();
    expect(lastUndoToast().message).toBe('«Король Талси»: усе переглянуто. Нова серія 17 груд.');
    expect(slot.querySelector('.motion-safe\\:animate-card-wash')).toHaveClass(
      'motion-reduce:hidden',
    );
    await waitFor(
      () =>
        expect(slot).toHaveClass(
          'motion-safe:animate-rail-card-out',
          'motion-reduce:animate-rail-card-fade-out',
        ),
      LOCK_WAIT,
    );
    await waitFor(
      () => expect(screen.queryByRole('link', { name: /Король Талси/ })).not.toBeInTheDocument(),
      LOCK_WAIT,
    );
  });

  it('asks to rate the show when the season ends with nothing else out', async () => {
    signIn(true);
    const finale = upNextItem({
      id: 'tulsa',
      title: 'Король Талси',
      season: 4,
      episode: 10,
      remainingAired: 1,
      isSeasonFinale: true,
    });
    serve([finale], []);
    renderSection();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Позначити переглянутою: Король Талси С4 Е10' }),
    );

    expect(lastUndoToast().message).toBe('Сезон 4 завершено: Король Талси');
    expect(
      await screen.findByRole('button', { name: 'Оцінити серіал Король Талси' }, LOCK_WAIT),
    ).toBeInTheDocument();
    expect(within(cardOf('Король Талси')).getByText('Сезон 4 завершено')).toBeInTheDocument();
  });

  it('brings the episode back when the undo toast is used', async () => {
    signIn(true);
    serve([severance, tulsa], [severance], [severance, tulsa]);
    renderSection();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Позначити переглянутою: Король Талси С4 Е8' }),
    );
    await waitFor(
      () => expect(screen.queryByRole('link', { name: /Король Талси/ })).not.toBeInTheDocument(),
      LOCK_WAIT,
    );

    lastUndoToast().onUndo();

    await screen.findByRole('link', { name: /Король Талси/ });
    expect(cardOf('Король Талси')).toHaveClass(
      'motion-safe:animate-rail-card-in',
      'motion-reduce:animate-rail-card-fade-in',
    );
    expect(track).toHaveBeenCalledWith('up_next_undo', {});
  });

  it('collapses the card at once when the show is paused from the menu', async () => {
    signIn(true);
    jest
      .mocked(libraryApi.pause)
      .mockResolvedValue({} as Awaited<ReturnType<typeof libraryApi.pause>>);
    serve([severance, tulsa], [tulsa]);
    renderSection();

    fireEvent.click(await screen.findByRole('button', { name: 'Ще дії: Розрив' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Поставити на паузу' }));

    await waitFor(() => expect(lastUndoToast().message).toBe('На паузі: Розрив'));
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Розрив/ })).not.toBeInTheDocument(),
    );
    expect(libraryApi.pause).toHaveBeenCalledWith('severance');
  });

  it('stops a rewatch from the menu, collapses the card and brings it back on undo', async () => {
    signIn(true);
    jest.mocked(libraryApi.stopRewatch).mockResolvedValue(undefined);
    jest.mocked(libraryApi.startRewatch).mockResolvedValue(undefined);
    const rewatched = { ...severance, isNew: false, rewatch: { viewingId: 'second', number: 2 } };
    serve([rewatched, tulsa], [tulsa], [rewatched, tulsa]);
    renderSection();

    fireEvent.click(await screen.findByRole('button', { name: 'Ще дії: Розрив' }));
    const stop = await screen.findByRole('menuitem', { name: 'Зупинити повторний перегляд' });
    expect(screen.queryByRole('menuitem', { name: 'Покинути' })).not.toBeInTheDocument();
    fireEvent.click(stop);

    await waitFor(() =>
      expect(lastUndoToast().message).toBe('Повторний перегляд зупинено: Розрив'),
    );
    await waitFor(() =>
      expect(screen.queryByRole('link', { name: /Розрив/ })).not.toBeInTheDocument(),
    );
    expect(libraryApi.stopRewatch).toHaveBeenCalledWith('severance', 'second');

    act(() => lastUndoToast().onUndo());

    expect(await screen.findByRole('link', { name: /Розрив/ })).toBeInTheDocument();
    await waitFor(() =>
      expect(libraryApi.startRewatch).toHaveBeenCalledWith('severance', 'second'),
    );
  });

  it('shakes on a failed mark and retries through the same card lock, even mid-shake', async () => {
    signIn(true);
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(episodeProgressApi.markWatched).mockRejectedValueOnce(new Error('offline'));
    serve([severance], [severance], [severanceNext]);
    renderSection();

    fireEvent.click(
      await screen.findByRole('button', { name: 'Позначити переглянутою: Розрив С2 Е3' }),
    );
    await waitFor(() => expect(toast.danger).toHaveBeenCalled());
    const shaking = screen.getByRole('link', { name: /Розрив/ }).parentElement!;
    expect(shaking).toHaveClass('motion-safe:animate-card-shake');

    const [, options] = jest.mocked(toast.danger).mock.calls[0]!;
    act(() => options?.actionProps?.onPress?.({} as never));

    expect(screen.getByRole('button', { name: 'Позначено: Розрив С2 Е3' })).toBeDisabled();
    expect(
      await screen.findByRole(
        'button',
        { name: 'Позначити переглянутою: Розрив С2 Е4' },
        LOCK_WAIT,
      ),
    ).toBeEnabled();
  });

  it('tracks opening a show with its position', async () => {
    signIn(true);
    serve([severance, tulsa]);
    renderSection();

    fireEvent.click(await screen.findByRole('link', { name: /Король Талси/ }));
    expect(track).toHaveBeenCalledWith('up_next_open', { position: 2 });
  });
});

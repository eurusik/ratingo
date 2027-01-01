import type { ReactNode } from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { useSearchParams } from 'next/navigation';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type WatchStats } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { finishReturning, markReturningHere, useClientNow } from '@/shared/lib';
import {
  DECEMBER_27,
  bucket,
  decemberStats,
  media,
  nothingWatched,
  yearStats,
} from '../model/watch-stats.fixture';
import { StatsView } from './stats-view';

jest.mock('next/navigation', () => ({
  usePathname: () => '/my/stats',
  useRouter: () => ({ push: jest.fn() }),
  useSearchParams: jest.fn(),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  libraryApi: { getWatchStats: jest.fn() },
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  useClientNow: jest.fn(),
  whenIdleOnFastConnection: () => undefined,
}));
jest.mock('@/widgets/library-nav', () => ({
  LibraryShell: ({ header, children }: Record<'header' | 'children', ReactNode>) => (
    <>
      {header}
      {children}
    </>
  ),
}));

const PLOT_WIDTH = 310;

function openAt(search: string) {
  window.history.replaceState(null, '', `/my/stats${search}`);
}

function renderStats(answer: WatchStats | Error) {
  jest
    .mocked(libraryApi.getWatchStats)
    .mockImplementation(() =>
      answer instanceof Error ? Promise.reject(answer) : Promise.resolve(answer),
    );
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = () => (
    <QueryClientProvider client={client}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <StatsView />
      </I18nProvider>
    </QueryClientProvider>
  );
  const { rerender, unmount } = render(view());
  return { followUrl: () => rerender(view()), unmount };
}

const bar = (name: RegExp) => screen.getByRole('button', { name });
const titleRows = () =>
  within(screen.getByRole('region', { name: /Що ви дивились|грудня|Найдовше/ }))
    .getAllByRole('link')
    .map((link) => link.textContent);

describe('StatsView', () => {
  beforeEach(() => {
    openAt('');
    jest.mocked(useClientNow).mockReturnValue(DECEMBER_27);
    jest
      .mocked(useSearchParams)
      .mockImplementation(() => new URLSearchParams(window.location.search) as never);
    jest.mocked(useAuth).mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      user: { id: 'viewer' },
    } as never);
  });

  afterEach(() => jest.clearAllMocks());

  it('shows the hours of the month and how they compare', async () => {
    renderStats(decemberStats());

    expect(await screen.findByRole('heading', { name: 'Грудень' })).toBeInTheDocument();
    expect(screen.getByText('3 год 51 хв')).toBeInTheDocument();
    expect(screen.getByText('На 2 год більше, ніж за ті самі дні листопада')).toBeInTheDocument();
    expect(screen.getByText('Найбільше: 13 грудня, 2 год 16 хв')).toBeInTheDocument();
    expect(titleRows()).toEqual(['МатрицяФільм · 1999 · повторно', 'ВедмідьСеріал · 3 серії']);
  });

  it('shows a picked day and goes back to the whole month', async () => {
    renderStats(decemberStats());
    await screen.findByRole('heading', { name: 'Грудень' });

    fireEvent.click(bar(/^5 грудня/));

    expect(bar(/^5 грудня/)).toHaveAttribute('aria-pressed', 'true');
    expect(screen.getByText('5 грудня, 1 год 35 хв')).toBeInTheDocument();
    expect(titleRows()).toEqual(['ВедмідьСеріал · 3 серії']);

    fireEvent.click(screen.getByRole('button', { name: 'Увесь місяць' }));

    expect(titleRows()).toHaveLength(2);
    expect(screen.queryByRole('button', { name: 'Увесь місяць' })).not.toBeInTheDocument();
  });

  it('keeps the titles of the month for a day without views', async () => {
    renderStats(decemberStats());
    await screen.findByRole('heading', { name: 'Грудень' });

    fireEvent.click(bar(/^6 грудня/));

    expect(screen.getByText('6 грудня, без переглядів')).toBeInTheDocument();
    expect(titleRows()).toHaveLength(2);
  });

  it('moves over the days with the keyboard', async () => {
    renderStats(decemberStats());
    await screen.findByRole('heading', { name: 'Грудень' });
    bar(/^13 грудня/).focus();

    fireEvent.keyDown(bar(/^13 грудня/), { key: 'ArrowLeft' });
    expect(bar(/^12 грудня/)).toHaveFocus();
    expect(bar(/^12 грудня/)).toHaveAttribute('aria-pressed', 'true');

    fireEvent.keyDown(bar(/^12 грудня/), { key: 'Escape' });
    expect(bar(/^12 грудня/)).toHaveAttribute('aria-pressed', 'false');
  });

  it('follows a finger that slides over the days', async () => {
    renderStats(decemberStats());
    await screen.findByRole('heading', { name: 'Грудень' });
    const track = bar(/^5 грудня/).closest('ul') as HTMLElement;
    track.setPointerCapture = jest.fn();
    track.getBoundingClientRect = () => ({ left: 0, width: PLOT_WIDTH }) as DOMRect;
    const at = (type: string, clientX: number, clientY = 0) =>
      fireEvent(
        track,
        Object.assign(new MouseEvent(type, { bubbles: true, clientX, clientY }), {
          pointerId: 1,
          isPrimary: true,
          pointerType: 'touch',
        }),
      );

    at('pointerdown', 100);
    at('pointermove', 104);
    expect(track.setPointerCapture).not.toHaveBeenCalled();
    at('pointermove', 125);
    at('pointerup', 125);

    expect(bar(/^13 грудня/)).toHaveAttribute('aria-pressed', 'true');

    at('pointerdown', 100);
    at('pointermove', 60, 90);
    at('pointerup', 60, 90);

    expect(bar(/^13 грудня/)).toHaveAttribute('aria-pressed', 'true');
  });

  it('opens the rest of a long list on demand', async () => {
    const titles = Array.from({ length: 7 }, (_, index) => ({
      media: media({ id: `title-${index}`, title: `Назва ${index}` }),
      minutes: 100 - index,
      count: 1,
      isRepeat: false,
      atOnceCount: 0,
    }));
    renderStats(decemberStats({ titles }));
    await screen.findByRole('heading', { name: 'Грудень' });
    expect(titleRows()).toHaveLength(5);

    fireEvent.click(screen.getByRole('button', { name: 'Показати всі 7' }));

    expect(titleRows()).toHaveLength(7);
  });

  it('comes back from a title to the same picked day', async () => {
    const stats = decemberStats();
    const first = renderStats(stats);
    fireEvent.click(await screen.findByRole('button', { name: /^25 грудня/ }));
    first.unmount();

    markReturningHere();
    renderStats(stats);

    expect(await screen.findByRole('button', { name: /^25 грудня/ })).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    finishReturning();
  });

  it('steps to the month before in place', async () => {
    const { followUrl } = renderStats(decemberStats());
    await screen.findByRole('heading', { name: 'Грудень' });
    const entries = window.history.length;

    fireEvent.click(screen.getByRole('button', { name: 'Попередній місяць' }));
    followUrl();

    expect(window.location.search).toBe('?period=month&at=2026-11');
    expect(window.history.length).toBe(entries);
    expect(screen.getByRole('heading', { name: 'Листопад' })).toBeInTheDocument();
  });

  it('opens a month picked in the year', async () => {
    openAt('?period=year&at=2026');
    renderStats(yearStats({ mostRewatched: [{ media: media({}), times: 2 }] }));
    await screen.findByRole('heading', { name: '2026' });
    expect(await screen.findByText('2 рази повторно')).toBeInTheDocument();

    fireEvent.click(bar(/^Вересень/));
    expect(screen.queryByRole('button', { name: 'Відкрити' })).not.toBeInTheDocument();
    fireEvent.click(bar(/^Жовтень/));
    fireEvent.click(screen.getByRole('button', { name: 'Відкрити' }));

    expect(window.location.search).toBe('?period=month&at=2026-10');
  });

  it('names what the chart leaves out', async () => {
    openAt('?period=all');
    renderStats(
      decemberStats({
        period: { mode: 'all', key: null },
        comparison: null,
        buckets: [bucket('2023', { movies: 1, minutes: 60 }), bucket('2024')],
        offChartMinutes: 120,
        totals: { untimed: 2 },
      }),
    );

    expect(await screen.findByRole('heading', { name: 'Від 2023 року' })).toBeInTheDocument();
    expect(
      screen.getByText('Ще 2 год без дати. Вони є в сумі, але не на графіку.'),
    ).toBeInTheDocument();
    expect(
      screen.getByText('Тривалість 2 переглядів невідома, тому їх немає в годинах.'),
    ).toBeInTheDocument();
  });

  it.each([
    [{ offChartMinutes: 231 }, 'Усе позначено за один раз, тож по днях показати нічого'],
    [{ offChartMinutes: 0 }, 'Тривалість переглядів невідома'],
  ])('explains a chart without bars %#', async (overrides, text) => {
    renderStats(decemberStats({ buckets: [bucket('2026-12-01')], ...overrides }));

    expect(await screen.findByText(text)).toBeInTheDocument();
  });

  it.each([
    [
      'a newcomer',
      { ...nothingWatched({ latestWatchedKey: null }), isEmptyHistory: true },
      'Тут зʼявиться ваша статистика',
      null,
    ],
    [
      'a month that has just begun',
      nothingWatched({ latestWatchedKey: '2026-11' }),
      'Грудень поки без переглядів',
      'Показати листопад',
    ],
    [
      'an empty month of the past',
      nothingWatched({ key: '2025-11', isCurrent: false }),
      'У листопаді 2025 року переглядів не було',
      'Показати грудень',
    ],
    [
      'views without dates',
      nothingWatched({ latestWatchedKey: null }),
      'Не знаємо, коли ви це дивились',
      'Показати весь час',
    ],
  ])('tells %s what is going on', async (_case, stats, title, action) => {
    renderStats(stats);

    const heading = await screen.findByRole('heading', { name: title });
    const actions = within(heading.parentElement as HTMLElement).queryAllByRole('button');
    expect(actions.map((button) => button.textContent)).toEqual(action === null ? [] : [action]);
  });

  it('leaves no unnamed period above a failure', async () => {
    renderStats(new Error('offline'));

    expect(await screen.findByText('Не вдалося завантажити статистику')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Попередній місяць' })).not.toBeInTheDocument();
  });

  it('keeps the skeleton when loading fails during the slide', async () => {
    document.documentElement.setAttribute('data-nav-transition', 'nav-forward');
    renderStats(new Error('offline'));
    await waitFor(() => expect(libraryApi.getWatchStats).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByText('Не вдалося завантажити статистику')).not.toBeInTheDocument();

    document.documentElement.removeAttribute('data-nav-transition');
    expect(await screen.findByText('Не вдалося завантажити статистику')).toBeInTheDocument();
  });

  it('offers to try again after a failure and keeps the switch', async () => {
    openAt('?period=month&at=2026-11');
    renderStats(new Error('offline'));

    const retry = await screen.findByRole('button', { name: 'Спробувати ще раз' });
    expect(screen.getByRole('heading', { name: 'Листопад' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Наступний місяць' })).toBeEnabled();
    jest.mocked(libraryApi.getWatchStats).mockResolvedValue(decemberStats());
    fireEvent.click(retry);

    await waitFor(() => expect(screen.getByText('3 год 51 хв')).toBeInTheDocument());
  });
});

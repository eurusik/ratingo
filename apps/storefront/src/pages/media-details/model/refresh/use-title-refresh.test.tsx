import type { ReactNode } from 'react';
import { act, render, renderHook, screen } from '@testing-library/react';
import { ToastProvider, toast } from '@heroui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useAuth } from '@ratingo/web-core/auth';
import { ApiError, ErrorCode } from '@ratingo/web-core/api';
import { moderationApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { onTitleRefreshed, type PageUpdate } from './refreshed-pages';
import { useTitleRefresh } from './use-title-refresh';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { startTitleRefresh: jest.fn(), getTitleRefresh: jest.fn() },
}));

const api = jest.mocked(moderationApi);
const refreshUser = jest.fn();
const BEAR = { mediaItemId: 'bear', type: 'show' as const, title: 'Ведмідь' };

function wrapper({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
}

const start = (title = BEAR) => renderHook(() => useTitleRefresh(title), { wrapper }).result;
const wait = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

async function refreshThatEnds(status: 'updated' | 'not_on_source' | 'failed') {
  api.getTitleRefresh.mockResolvedValue({ refreshId: 'run', status });
  const result = start();
  act(() => result.current.refresh());
  await wait(1300);
  return result;
}

const openPage = (update: PageUpdate) => onTitleRefreshed('bear', async () => update);

describe('refreshing a title', () => {
  beforeEach(() => {
    jest.useFakeTimers();
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(useAuth).mockReturnValue({ refreshUser } as never);
    api.startTitleRefresh.mockResolvedValue({ refreshId: 'run', status: 'running' });
    api.getTitleRefresh.mockResolvedValue({ refreshId: 'run', status: 'running' });
    render(<ToastProvider />);
  });

  afterEach(() => {
    act(() => toast.clear());
    act(() => jest.runOnlyPendingTimers());
    jest.useRealTimers();
    jest.restoreAllMocks();
    jest.clearAllMocks();
  });

  it('tells what changed on the open page', async () => {
    const leave = openPage({ kind: 'changed', summary: '10 нових серій' });

    const result = await refreshThatEnds('updated');

    expect(screen.getByText('Дані оновлено')).toBeInTheDocument();
    expect(screen.getByText('10 нових серій')).toBeInTheDocument();
    expect(screen.queryByText('Оновлюємо дані…')).not.toBeInTheDocument();
    expect(result.current.isRefreshing).toBe(false);
    leave();
  });

  it('says nothing is new when the page stayed the same', async () => {
    const leave = openPage({ kind: 'same' });

    await refreshThatEnds('updated');

    expect(screen.getByText('Нового немає')).toBeInTheDocument();
    leave();
  });

  it('names the title after its page was left and updates that page on return', async () => {
    await refreshThatEnds('updated');

    expect(screen.getByText('Дані оновлено')).toBeInTheDocument();
    expect(screen.getByText('Ведмідь')).toBeInTheDocument();
    const updatePage = jest.fn(async () => ({ kind: 'same' as const }));
    onTitleRefreshed('bear', updatePage)();
    onTitleRefreshed('bear', updatePage)();
    expect(updatePage).toHaveBeenCalledTimes(1);
  });

  it('says the source has no such title and does not offer another try', async () => {
    await refreshThatEnds('not_on_source');

    expect(screen.getByText('На TMDB цього серіалу вже немає')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ще раз' })).not.toBeInTheDocument();
  });

  it('starts again from the message about a failure', async () => {
    await refreshThatEnds('failed');
    expect(screen.getByText('Не вдалося оновити')).toBeInTheDocument();

    act(() => screen.getByRole('button', { name: 'Ще раз' }).click());
    await wait(0);

    expect(api.startTitleRefresh).toHaveBeenCalledTimes(2);
    expect(screen.getByText('Оновлюємо дані…')).toBeInTheDocument();
    await wait(1300);
  });

  it('promises to tell when it takes long, and survives a lost check', async () => {
    const result = start();
    act(() => result.current.refresh());
    await wait(2400);
    api.getTitleRefresh.mockRejectedValueOnce(new TypeError('Failed to fetch'));
    await wait(8000);

    expect(screen.getByText('Скажемо, коли буде готово')).toBeInTheDocument();
    expect(result.current.isRefreshing).toBe(true);
    api.getTitleRefresh.mockResolvedValue({ refreshId: 'run', status: 'failed' });
    await wait(1300);
    expect(screen.getByText('Не вдалося оновити')).toBeInTheDocument();
  });

  it('runs once and brings back a dismissed message when asked again', async () => {
    const result = start();
    act(() => result.current.refresh());
    await wait(0);
    act(() => toast.clear());
    await wait(500);
    expect(screen.queryByText('Оновлюємо дані…')).not.toBeInTheDocument();

    act(() => result.current.refresh());
    await wait(0);

    expect(screen.getByText('Оновлюємо дані…')).toBeInTheDocument();
    expect(api.startTitleRefresh).toHaveBeenCalledTimes(1);
    api.getTitleRefresh.mockResolvedValue({ refreshId: 'run', status: 'failed' });
    await wait(1300);
  });

  it('fails at once without a connection', async () => {
    jest.spyOn(navigator, 'onLine', 'get').mockReturnValue(false);
    const result = start();

    act(() => result.current.refresh());
    await wait(0);

    expect(screen.getByText('Не вдалося оновити')).toBeInTheDocument();
    expect(api.startTitleRefresh).not.toHaveBeenCalled();
  });

  it('stops asking when the role was taken away', async () => {
    api.getTitleRefresh.mockRejectedValue(
      new ApiError(ErrorCode.MODERATION_ACCESS_REQUIRED, 403, 'No access'),
    );
    const result = start();
    act(() => result.current.refresh());
    await wait(5000);

    expect(api.getTitleRefresh).toHaveBeenCalledTimes(1);
    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(screen.getByText('Ви більше не модератор')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Ще раз' })).not.toBeInTheDocument();
  });
});

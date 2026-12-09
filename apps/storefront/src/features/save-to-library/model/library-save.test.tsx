import { act, renderHook, waitFor } from '@testing-library/react';
import { toast } from '@heroui/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ReactNode } from 'react';
import { CALENDAR_QUERY_KEY } from '@/entities/episode';
import { useLibraryStore } from '@/entities/library';
import { remindersKey } from '@/entities/subscription';
import { libraryApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { useLibrarySave } from './library-save';

jest.mock('@/shared/api', () => ({
  libraryApi: { getSaveStatuses: jest.fn(), save: jest.fn(), unsave: jest.fn() },
}));
jest.mock('@heroui/react', () => ({
  ...jest.requireActual('@heroui/react'),
  toast: Object.assign(jest.fn(), { danger: jest.fn(), close: jest.fn() }),
}));

const DUNE = { mediaItemId: 'dune-id', title: 'Дюна' };
const REMINDERS = remindersKey('user-id');
const CALENDAR = [...CALENDAR_QUERY_KEY, 'week'];

function renderWithReminders() {
  const queryClient = new QueryClient();
  queryClient.setQueryData(REMINDERS, []);
  queryClient.setQueryData(CALENDAR, []);
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(() => useLibrarySave(), { wrapper });
  const remindersStale = () => queryClient.getQueryState(REMINDERS)?.isInvalidated;
  const settled = () => queryClient.isMutating() === 0;
  const calendarStale = () => queryClient.getQueryState(CALENDAR)?.isInvalidated;
  const markRemindersFresh = () => queryClient.setQueryData(REMINDERS, []);
  return { result, remindersStale, calendarStale, settled, markRemindersFresh };
}

describe('useLibrarySave reminders', () => {
  afterEach(() => jest.clearAllMocks());

  it('refreshes reminders once a title lands in for later, since the API subscribes to its release', async () => {
    jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({});
    jest.mocked(libraryApi.save).mockResolvedValue({ isForLater: true, isConsidering: false });
    const { result, remindersStale, calendarStale } = renderWithReminders();

    act(() => result.current.save(DUNE));

    await waitFor(() => expect(remindersStale()).toBe(true));
    expect(calendarStale()).toBe(true);
  });

  it('refreshes reminders once a title leaves for later, since the API drops its automatic ones', async () => {
    jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({});
    jest.mocked(libraryApi.save).mockResolvedValue({ isForLater: true, isConsidering: false });
    jest.mocked(libraryApi.unsave).mockResolvedValue({ isForLater: false, isConsidering: false });
    const { result, remindersStale, settled, markRemindersFresh } = renderWithReminders();
    act(() => result.current.save(DUNE));
    await waitFor(() => expect(settled()).toBe(true));
    jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({
      [DUNE.mediaItemId]: { isForLater: true, isConsidering: false },
    });
    markRemindersFresh();

    act(() => result.current.removeIfSaved(DUNE, 'removed'));

    await waitFor(() => expect(libraryApi.unsave).toHaveBeenCalled());
    await waitFor(() => expect(remindersStale()).toBe(true));
  });

  it('leaves reminders alone when the title was already for later', async () => {
    jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({
      [DUNE.mediaItemId]: { isForLater: true, isConsidering: false },
    });
    const { result, remindersStale, settled } = renderWithReminders();

    act(() => result.current.save(DUNE));

    await waitFor(() => expect(libraryApi.getSaveStatuses).toHaveBeenCalled());
    await waitFor(() => expect(settled()).toBe(true));
    expect(libraryApi.save).not.toHaveBeenCalled();
    expect(remindersStale()).toBe(false);
  });
});

const SAVED = { isForLater: true, isConsidering: false };
const ARRIVAL = { mediaItemId: 'arrival-id', title: 'Прибуття' };

function timedOut(): Error {
  return Object.assign(new Error('Request timed out'), { name: 'TimeoutError' });
}

function renderLibrarySave() {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(() => ({ actions: useLibrarySave(), store: useLibraryStore() }), {
    wrapper,
  });
  const settled = () => queryClient.isMutating() === 0;
  return { result, settled };
}

describe('useLibrarySave on a slow connection', () => {
  afterEach(() => jest.clearAllMocks());

  it('keeps the title saved without an error when saving timed out but the server saved it', async () => {
    jest
      .mocked(libraryApi.getSaveStatuses)
      .mockResolvedValueOnce({})
      .mockResolvedValue({ [DUNE.mediaItemId]: SAVED });
    jest.mocked(libraryApi.save).mockRejectedValue(timedOut());
    const { result, settled } = renderLibrarySave();

    act(() => result.current.actions.save(DUNE));

    await waitFor(() => expect(settled()).toBe(true));
    expect(toast.danger).not.toHaveBeenCalled();
    expect(result.current.store.read(DUNE.mediaItemId)).toEqual(SAVED);
  });

  it('asks the server with a short limit, so a real failure is not delayed much', async () => {
    jest
      .mocked(libraryApi.getSaveStatuses)
      .mockResolvedValueOnce({})
      .mockResolvedValue({ [DUNE.mediaItemId]: SAVED });
    jest.mocked(libraryApi.save).mockRejectedValue(timedOut());
    const { result, settled } = renderLibrarySave();

    act(() => result.current.actions.save(DUNE));

    await waitFor(() => expect(settled()).toBe(true));
    expect(libraryApi.getSaveStatuses).toHaveBeenLastCalledWith([DUNE.mediaItemId], {
      timeout: 5_000,
    });
  });

  it('keeps the title removed without an error when removing timed out but the server removed it', async () => {
    jest
      .mocked(libraryApi.getSaveStatuses)
      .mockResolvedValueOnce({ [DUNE.mediaItemId]: SAVED })
      .mockResolvedValue({});
    jest.mocked(libraryApi.unsave).mockRejectedValue(timedOut());
    const { result, settled } = renderLibrarySave();
    act(() => result.current.store.write(DUNE.mediaItemId, SAVED));

    act(() => result.current.actions.removeIfSaved(DUNE, 'removed'));

    await waitFor(() => expect(libraryApi.unsave).toHaveBeenCalled());
    await waitFor(() => expect(settled()).toBe(true));
    expect(toast.danger).not.toHaveBeenCalled();
    expect(result.current.store.read(DUNE.mediaItemId)).toEqual({
      isForLater: false,
      isConsidering: false,
    });
  });

  it('asks the server and then shows the error when saving timed out and the title was not saved', async () => {
    jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({});
    jest.mocked(libraryApi.save).mockRejectedValue(timedOut());
    const { result, settled } = renderLibrarySave();

    act(() => result.current.actions.save(DUNE));

    await waitFor(() => expect(settled()).toBe(true));
    expect(libraryApi.getSaveStatuses).toHaveBeenCalledTimes(2);
    expect(toast.danger).toHaveBeenCalledTimes(1);
  });

  it('shows the error when the server cannot be asked either', async () => {
    jest
      .mocked(libraryApi.getSaveStatuses)
      .mockResolvedValueOnce({})
      .mockRejectedValue(new TypeError('Failed to fetch'));
    jest.mocked(libraryApi.save).mockRejectedValue(timedOut());
    const { result, settled } = renderLibrarySave();

    act(() => result.current.actions.save(DUNE));

    await waitFor(() => expect(settled()).toBe(true));
    expect(libraryApi.getSaveStatuses).toHaveBeenCalledTimes(2);
    expect(toast.danger).toHaveBeenCalledTimes(1);
  });

  it('shows the error without asking again when the server answered and refused the save', async () => {
    jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({});
    jest.mocked(libraryApi.save).mockRejectedValue(new Error('Internal Server Error'));
    const { result, settled } = renderLibrarySave();

    act(() => result.current.actions.save(DUNE));

    await waitFor(() => expect(settled()).toBe(true));
    expect(libraryApi.getSaveStatuses).toHaveBeenCalledTimes(1);
    expect(toast.danger).toHaveBeenCalledTimes(1);
  });

  it('saves another title while the first one is still waiting for the server', async () => {
    jest.mocked(libraryApi.getSaveStatuses).mockResolvedValue({});
    jest
      .mocked(libraryApi.save)
      .mockImplementation((mediaItemId) =>
        mediaItemId === DUNE.mediaItemId ? new Promise(() => undefined) : Promise.resolve(SAVED),
      );
    const { result } = renderLibrarySave();

    act(() => result.current.actions.save(DUNE));
    act(() => result.current.actions.save(ARRIVAL));

    await waitFor(() =>
      expect(libraryApi.save).toHaveBeenCalledWith(ARRIVAL.mediaItemId, 'for_later'),
    );
  });
});

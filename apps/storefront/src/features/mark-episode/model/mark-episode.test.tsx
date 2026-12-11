import type { ReactNode } from 'react';
import { act, renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { episodeProgressApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';
import {
  useIsMarkingEpisode,
  useMarkEpisode,
  type EpisodeMark,
  type MarkEpisodeOptions,
} from './mark-episode';

jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  episodeProgressApi: { markWatched: jest.fn(), markUnwatched: jest.fn() },
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  showUndoToast: jest.fn(),
  closeUndoToast: jest.fn(),
  track: jest.fn(),
}));
jest.mock('@heroui/react', () => ({
  ...jest.requireActual('@heroui/react'),
  toast: Object.assign(jest.fn(), { danger: jest.fn(() => 'failure-toast'), close: jest.fn() }),
}));

const SEVERANCE: EpisodeMark = {
  show: { mediaItemId: 'severance-id', title: 'Розрив' },
  episodeId: 'episode-1',
  code: 'S02E03',
};

type UndoToastOptions = Parameters<typeof showUndoToast>[0];
type FailureToastOptions = NonNullable<Parameters<typeof toast.danger>[1]>;

function deferred() {
  let resolve: () => void = () => undefined;
  const promise = new Promise<void>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

function setup(options?: MarkEpisodeOptions) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  const { result } = renderHook(
    () => ({
      mark: useMarkEpisode(options),
      isMarking: useIsMarkingEpisode(SEVERANCE.episodeId),
    }),
    { wrapper },
  );
  return { result, invalidate };
}

function lastUndoToast(): UndoToastOptions {
  const calls = jest.mocked(showUndoToast).mock.calls;
  return calls[calls.length - 1]![0];
}

function lastFailureToast(): { message: unknown; options: FailureToastOptions | undefined } {
  const calls = jest.mocked(toast.danger).mock.calls;
  const [message, options] = calls[calls.length - 1]!;
  return { message, options };
}

describe('useMarkEpisode', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    jest.mocked(episodeProgressApi.markWatched).mockResolvedValue(undefined);
    jest.mocked(episodeProgressApi.markUnwatched).mockResolvedValue(undefined);
  });

  afterEach(() => jest.restoreAllMocks());

  it('names the show and the episode in an undo toast and saves the mark', async () => {
    const { result } = setup();

    act(() => result.current.mark(SEVERANCE));

    expect(lastUndoToast()).toMatchObject({
      key: 'severance-id',
      message: 'Переглянуто: Розрив S02E03',
      undoLabel: 'Скасувати',
    });
    await waitFor(() =>
      expect(track).toHaveBeenCalledWith('library_action', { action: 'markEpisodeWatched' }),
    );
    expect(episodeProgressApi.markWatched).toHaveBeenCalledWith('episode-1');
  });

  it('refreshes episode progress, the calendar, the library lists and up next', async () => {
    const { result, invalidate } = setup();

    act(() => result.current.mark(SEVERANCE));

    await waitFor(() => expect(track).toHaveBeenCalled());
    const keys = invalidate.mock.calls.map(([filters]) => filters?.queryKey);
    expect(keys).toEqual(
      expect.arrayContaining([
        ['episode-progress'],
        ['calendar'],
        ['up-next'],
        ['library', 'lists'],
      ]),
    );
  });

  it('unmarks the episode once the mark is saved when undone', async () => {
    const { result } = setup();

    act(() => result.current.mark(SEVERANCE));
    act(() => lastUndoToast().onUndo());

    await waitFor(() => expect(episodeProgressApi.markUnwatched).toHaveBeenCalledWith('episode-1'));
  });

  it('offers to try again when saving fails, and the retry marks the same episode', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(episodeProgressApi.markWatched).mockRejectedValueOnce(new Error('offline'));
    const { result } = setup();

    act(() => result.current.mark(SEVERANCE));

    await waitFor(() => expect(toast.danger).toHaveBeenCalled());
    const { message, options } = lastFailureToast();
    expect(message).toBe('Не вдалося позначити: Розрив S02E03');
    expect(options?.timeout).toBe(0);
    expect(closeUndoToast).toHaveBeenCalledWith('severance-id');
    expect(options?.actionProps?.children).toBe('Ще раз');
    expect(track).not.toHaveBeenCalled();

    await waitFor(() => expect(result.current.isMarking).toBe(false));
    act(() => options?.actionProps?.onPress?.({} as never));

    expect(toast.close).toHaveBeenCalledWith('failure-toast');
    await waitFor(() => expect(episodeProgressApi.markWatched).toHaveBeenCalledTimes(2));
    expect(episodeProgressApi.markWatched).toHaveBeenLastCalledWith('episode-1');
  });

  it('reports the failure before the refresh finishes and stays pending until it does', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(episodeProgressApi.markWatched).mockRejectedValueOnce(new Error('offline'));
    const { result, invalidate } = setup();
    invalidate.mockReturnValue(new Promise(() => undefined));

    act(() => result.current.mark(SEVERANCE));

    await waitFor(() => expect(toast.danger).toHaveBeenCalled());
    expect(result.current.isMarking).toBe(true);
  });

  it('shows a plain failure toast when the caller turns retry off', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(episodeProgressApi.markWatched).mockRejectedValueOnce(new Error('offline'));
    const { result } = setup({ retryOnFailure: false });

    act(() => result.current.mark(SEVERANCE));

    await waitFor(() => expect(toast.danger).toHaveBeenCalled());
    expect(lastFailureToast().options?.actionProps).toBeUndefined();
  });

  it('names the episode in a plain failure toast when undoing fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(episodeProgressApi.markUnwatched).mockRejectedValueOnce(new Error('offline'));
    const { result } = setup();

    act(() => result.current.mark(SEVERANCE));
    act(() => lastUndoToast().onUndo());

    await waitFor(() => expect(toast.danger).toHaveBeenCalled());
    expect(lastFailureToast()).toEqual({
      message: 'Не вдалося скасувати: Розрив S02E03',
      options: undefined,
    });
  });

  it('does not unmark an episode whose mark failed', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(episodeProgressApi.markWatched).mockRejectedValueOnce(new Error('offline'));
    const { result } = setup();

    act(() => result.current.mark(SEVERANCE));
    act(() => lastUndoToast().onUndo());

    await waitFor(() => expect(toast.danger).toHaveBeenCalled());
    await waitFor(() => expect(result.current.isMarking).toBe(false));
    expect(episodeProgressApi.markUnwatched).not.toHaveBeenCalled();
  });

  it('is pending while saving and ignores another tap on the same episode', async () => {
    const save = deferred();
    jest.mocked(episodeProgressApi.markWatched).mockReturnValueOnce(save.promise);
    const { result } = setup();

    act(() => result.current.mark(SEVERANCE));
    await waitFor(() => expect(result.current.isMarking).toBe(true));
    act(() => result.current.mark(SEVERANCE));

    expect(episodeProgressApi.markWatched).toHaveBeenCalledTimes(1);
    expect(showUndoToast).toHaveBeenCalledTimes(1);

    await act(async () => save.resolve());
    await waitFor(() => expect(result.current.isMarking).toBe(false));
  });

  it('sends one mark for two taps in a row', async () => {
    const { result } = setup();

    act(() => {
      result.current.mark(SEVERANCE);
      result.current.mark(SEVERANCE);
    });

    await waitFor(() => expect(track).toHaveBeenCalled());
    expect(episodeProgressApi.markWatched).toHaveBeenCalledTimes(1);
  });

  it('marks another episode while one is still saving', async () => {
    jest.mocked(episodeProgressApi.markWatched).mockReturnValueOnce(deferred().promise);
    const { result } = setup();

    act(() => result.current.mark(SEVERANCE));
    act(() => result.current.mark({ ...SEVERANCE, episodeId: 'episode-2', code: 'S02E04' }));

    await waitFor(() => expect(episodeProgressApi.markWatched).toHaveBeenCalledWith('episode-2'));
  });

  it('uses the toast the caller gives', () => {
    const { result } = setup({
      markedToast: (mark) => ({ message: `Наздогнав: ${mark.show.title}`, description: 'later' }),
    });

    act(() => result.current.mark(SEVERANCE));

    expect(lastUndoToast()).toMatchObject({ message: 'Наздогнав: Розрив', description: 'later' });
  });
});

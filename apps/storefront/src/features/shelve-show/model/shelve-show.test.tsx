import type { ReactNode } from 'react';
import { renderHook, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { libraryApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { closeUndoToast, showUndoToast, track } from '@/shared/lib';
import { useShelveShow } from './shelve-show';

jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  libraryApi: { pause: jest.fn(), resume: jest.fn(), setState: jest.fn() },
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

const SHOW = { mediaItemId: 'severance-id', title: 'Розрив', type: 'show' as const };

function setup() {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useShelveShow(), { wrapper }).result;
}

function lastUndoToast() {
  const calls = jest.mocked(showUndoToast).mock.calls;
  return calls[calls.length - 1]![0];
}

describe('useShelveShow', () => {
  beforeEach(() => jest.clearAllMocks());

  it('pauses the show with an undo toast that resumes it', async () => {
    jest.mocked(libraryApi.pause).mockResolvedValue({} as never);
    jest.mocked(libraryApi.resume).mockResolvedValue({} as never);
    const onUndo = jest.fn();
    const result = setup();

    result.current(SHOW, 'paused', { onUndo });

    expect(lastUndoToast()).toMatchObject({ message: 'На паузі: Розрив', undoLabel: 'Скасувати' });
    await waitFor(() => expect(track).toHaveBeenCalledWith('library_action', { action: 'pause' }));

    lastUndoToast().onUndo();
    await waitFor(() => expect(libraryApi.resume).toHaveBeenCalledWith('severance-id'));
    expect(onUndo).toHaveBeenCalled();
  });

  it('drops the show and on failure closes the undo toast and reports it', async () => {
    jest.mocked(libraryApi.setState).mockRejectedValue(new Error('offline'));
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const onFailed = jest.fn();
    const result = setup();

    result.current(SHOW, 'dropped', { onFailed });

    expect(lastUndoToast().message).toBe('Покинуто: Розрив');
    await waitFor(() => expect(onFailed).toHaveBeenCalled());
    expect(libraryApi.setState).toHaveBeenCalledWith('severance-id', 'dropped', 'show');
    expect(closeUndoToast).toHaveBeenCalledWith('severance-id');
    expect(toast.danger).toHaveBeenCalledWith('Не вдалося оновити список. Спробуйте ще раз.');
  });
});

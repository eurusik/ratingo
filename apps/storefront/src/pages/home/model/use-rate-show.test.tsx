import type { ReactNode } from 'react';
import { act, renderHook } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { libraryApi, type UserMediaState } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { showUndoToast } from '@/shared/lib';
import { useRateShow } from './use-rate-show';

jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  libraryApi: { getMediaState: jest.fn(), setRating: jest.fn() },
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  showUndoToast: jest.fn(),
  track: jest.fn(),
}));

const SHOW = { mediaItemId: 'tulsa-id', title: 'Король Талси' };

function setup() {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  return renderHook(() => useRateShow(), { wrapper }).result;
}

describe('useRateShow', () => {
  beforeEach(() => jest.clearAllMocks());

  it('rates the show and lets undo bring back the earlier rating', async () => {
    jest.mocked(libraryApi.getMediaState).mockResolvedValue({ rating: 75 } as UserMediaState);
    jest.mocked(libraryApi.setRating).mockResolvedValue({ rating: 90 } as UserMediaState);
    const rateShow = setup();

    await act(async () => {
      await expect(rateShow.current(SHOW, 90)).resolves.toBe(true);
    });

    expect(libraryApi.setRating).toHaveBeenCalledWith('tulsa-id', 90, 'show');
    const [{ message, onUndo }] = jest.mocked(showUndoToast).mock.calls[0]!;
    expect(message).toBe('Оцінено: Король Талси');

    await act(async () => onUndo());
    expect(libraryApi.setRating).toHaveBeenLastCalledWith('tulsa-id', 75, 'show');
  });
});

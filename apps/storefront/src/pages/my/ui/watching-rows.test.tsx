import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { episodeProgressApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { showUndoToast } from '@/shared/lib';
import type { LibraryActions } from '../model/library-actions';
import type { FreshRow } from '../model/watching-sections';
import { FreshEpisodeRow } from './watching-rows';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  episodeProgressApi: { markWatched: jest.fn(), markUnwatched: jest.fn() },
}));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  showUndoToast: jest.fn(),
  track: jest.fn(),
}));
jest.mock('@heroui/react', () => ({
  ...jest.requireActual('@heroui/react'),
  toast: Object.assign(jest.fn(), { danger: jest.fn(), close: jest.fn() }),
}));

const NOW = Date.parse('2026-12-11T12:00:00Z');

const ROW: FreshRow = {
  kind: 'fresh',
  title: { mediaItemId: 'severance-id', type: 'show', slug: 'severance', title: 'Розрив' },
  episode: { episodeId: 'episode-1', seasonNumber: 2, episodeNumber: 3, airDate: '2026-12-10' },
  showRecordId: 'severance-record',
  isNewSeason: false,
};

function renderRow() {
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
  render(<FreshEpisodeRow row={ROW} actions={{} as LibraryActions} now={NOW} />, { wrapper });
}

describe('FreshEpisodeRow', () => {
  beforeEach(() => jest.clearAllMocks());

  afterEach(() => jest.restoreAllMocks());

  it('marks the episode with the same toast as before', async () => {
    jest.mocked(episodeProgressApi.markWatched).mockResolvedValue(undefined);
    renderRow();

    fireEvent.click(screen.getByRole('button', { name: /Позначити переглянутою: Розрив/ }));

    expect(showUndoToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Переглянуто: Розрив С2 · Е3', undoLabel: 'Скасувати' }),
    );
    await waitFor(() => expect(episodeProgressApi.markWatched).toHaveBeenCalledWith('episode-1'));
  });

  it('offers «Ще раз» when marking fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(episodeProgressApi.markWatched).mockRejectedValue(new Error('offline'));
    renderRow();

    fireEvent.click(screen.getByRole('button', { name: /Позначити переглянутою: Розрив/ }));

    await waitFor(() =>
      expect(toast.danger).toHaveBeenCalledWith(
        'Не вдалося позначити: Розрив С2 · Е3',
        expect.objectContaining({ actionProps: expect.objectContaining({ children: 'Ще раз' }) }),
      ),
    );
  });
});

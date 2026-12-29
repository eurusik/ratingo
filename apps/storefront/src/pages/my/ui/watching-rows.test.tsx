import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { toast } from '@heroui/react';
import { episodeProgressApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { showUndoToast } from '@/shared/lib';
import type { LibraryActions } from '../model/library-actions';
import type { FreshRow, NextRow, WaitingRow } from '../model/watching-sections';
import { FreshEpisodeRow, NextEpisodeRow, WaitingRowItem } from './watching-rows';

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
jest.mock('@/features/media-reminder', () => ({ ReminderToggle: () => null }));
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

function renderWithProviders(ui: ReactNode) {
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
  render(ui, { wrapper });
}

function renderRow(row: FreshRow = ROW) {
  renderWithProviders(<FreshEpisodeRow row={row} actions={{} as LibraryActions} now={NOW} />);
}

describe('FreshEpisodeRow', () => {
  beforeEach(() => jest.clearAllMocks());

  afterEach(() => jest.restoreAllMocks());

  it('marks the episode with the same toast as before', async () => {
    jest.mocked(episodeProgressApi.markWatched).mockResolvedValue(undefined);
    renderRow();

    fireEvent.click(screen.getByRole('button', { name: /Позначити переглянутою: Розрив/ }));

    expect(showUndoToast).toHaveBeenCalledWith(
      expect.objectContaining({ message: 'Переглянуто: Розрив С2 Е3', undoLabel: 'Скасувати' }),
    );
    await waitFor(() => expect(episodeProgressApi.markWatched).toHaveBeenCalledWith('episode-1'));
  });

  it('never says that an open episode came out in the future', () => {
    renderRow({ ...ROW, episode: { ...ROW.episode, airDate: '2026-12-12T12:00:00Z' } });

    expect(screen.getByText(/сьогодні/i)).toBeInTheDocument();
  });

  it('offers «Ще раз» when marking fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => undefined);
    jest.mocked(episodeProgressApi.markWatched).mockRejectedValue(new Error('offline'));
    renderRow();

    fireEvent.click(screen.getByRole('button', { name: /Позначити переглянутою: Розрив/ }));

    await waitFor(() =>
      expect(toast.danger).toHaveBeenCalledWith(
        'Не вдалося позначити: Розрив С2 Е3',
        expect.objectContaining({ actionProps: expect.objectContaining({ children: 'Ще раз' }) }),
      ),
    );
  });
});

describe('WaitingRowItem', () => {
  const waitingRow = (airedFrom: string): WaitingRow => ({
    kind: 'waiting',
    title: ROW.title,
    episode: { seasonNumber: 2, episodeNumber: 4, airDate: '2026-12-11T17:00:00Z', airedFrom },
  });
  const renderWaiting = (row: WaitingRow) =>
    renderWithProviders(<WaitingRowItem row={row} actions={{} as LibraryActions} now={NOW} />);

  it('names the date of an episode that is not open yet', () => {
    renderWaiting(waitingRow('2026-12-11T17:00:00Z'));

    expect(screen.getByText(/11 груд/)).toBeInTheDocument();
  });

  it('names no date once a day-only episode is open', () => {
    renderWaiting(waitingRow('2026-12-10T22:00:00Z'));

    expect(screen.queryByText(/11 груд/)).not.toBeInTheDocument();
  });
});

describe('NextEpisodeRow', () => {
  const next: NextRow = {
    kind: 'next',
    title: ROW.title,
    episode: { ...ROW.episode, episodeId: 'episode-1' },
    watched: 5,
    total: 7,
    rewatch: null,
  };
  const REWATCH = { viewingId: 'second', number: 2 };
  const renderNext = (row: NextRow, actions: Partial<LibraryActions> = {}) =>
    renderWithProviders(<NextEpisodeRow row={row} actions={actions as LibraryActions} />);
  const openMenu = async () => {
    fireEvent.click(screen.getAllByRole('button', { name: 'Ще дії: Розрив' })[0]);
    await screen.findByRole('menu');
  };

  it('says which viewing it is and how much of it is left', () => {
    renderNext({ ...next, rewatch: REWATCH });

    expect(screen.getByText('2-й перегляд, ще 2 серії')).toBeInTheDocument();
  });

  it('stops a rewatch instead of dropping the show', async () => {
    const stopRewatch = jest.fn();
    renderNext({ ...next, rewatch: REWATCH }, { stopRewatch });
    await openMenu();

    expect(screen.queryByRole('menuitem', { name: 'Покинути' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('menuitem', { name: 'Зупинити повторний перегляд' }));

    await waitFor(() => expect(stopRewatch).toHaveBeenCalledWith(ROW.title, REWATCH));
  });

  it('offers to drop a show watched for the first time', async () => {
    renderNext(next);
    await openMenu();

    expect(screen.getByRole('menuitem', { name: 'Покинути' })).toBeInTheDocument();
    expect(screen.queryByRole('menuitem', { name: /Зупинити/ })).not.toBeInTheDocument();
  });
});

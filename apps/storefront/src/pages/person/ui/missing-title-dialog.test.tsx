import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { catalogApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { creditFixture, imageFixture } from '../model/person-fixtures.testing';
import { MissingCreditTile } from './missing-credit-tile';
import { MissingTitleDialog } from './missing-title-dialog';

const push = jest.fn();

jest.mock('next/navigation', () => ({ useRouter: () => ({ push }) }));

jest.mock('@/shared/api', () => ({
  catalogApi: { importMedia: jest.fn(), getImportStatus: jest.fn() },
}));

const importMedia = jest.mocked(catalogApi.importMedia);
const getImportStatus = jest.mocked(catalogApi.getImportStatus);
const uk = getDictionary('uk');
const INCENDIES = creditFixture({
  tmdbId: 46738,
  title: 'Пожежі',
  media: null,
  poster: imageFixture('incendies.jpg'),
});
const TILE_NAME = 'Відкрити «Пожежі»: додамо в Ratingo';

function renderTile() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const invalidateQueries = jest.spyOn(queryClient, 'invalidateQueries');
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={uk}>
        <MissingTitleDialog>
          <MissingCreditTile credit={INCENDIES} title="Пожежі" posterSize="grid" />
        </MissingTitleDialog>
      </I18nProvider>
    </QueryClientProvider>,
  );
  return { invalidateQueries };
}

function pressTile() {
  fireEvent.click(screen.getByRole('button', { name: TILE_NAME }));
}

describe('MissingTitleDialog', () => {
  beforeEach(() => {
    push.mockReset();
    importMedia.mockReset();
    getImportStatus.mockReset();
    window.gtag = jest.fn();
  });

  afterEach(() => {
    delete (window as { gtag?: unknown }).gtag;
  });

  it('shows the preparing screen for the pressed title while the import runs', async () => {
    importMedia.mockReturnValue(new Promise(() => {}));
    renderTile();

    pressTile();

    expect(await screen.findByRole('status')).toHaveTextContent(uk.titleImport.preparing);
    expect(screen.getByText('Додаємо «Пожежі» до Ratingo. Це займе кілька секунд.')).toBeVisible();
    expect(importMedia).toHaveBeenCalledWith('movie', 46738);
    expect(window.gtag).toHaveBeenCalledWith('event', 'open_title', {
      origin: 'person',
      media_type: 'movie',
      in_catalog: 'false',
    });
  });

  it('opens the title page when it is ready and refreshes every person', async () => {
    importMedia.mockResolvedValue({
      status: 'exists',
      type: 'movie',
      tmdbId: 46738,
      slug: 'incendies',
    });
    const { invalidateQueries } = renderTile();

    pressTile();

    await waitFor(() => expect(push).toHaveBeenCalledWith('/movies/incendies'));
    expect(screen.queryByRole('status')).not.toBeInTheDocument();
    expect(invalidateQueries).toHaveBeenCalledWith({ queryKey: ['person'], refetchType: 'all' });
    expect(invalidateQueries).toHaveBeenCalledWith({
      queryKey: ['person-credits'],
      refetchType: 'all',
    });
  });

  it('offers to try again when the import fails', async () => {
    importMedia
      .mockResolvedValueOnce({ status: 'not_found', type: 'movie', tmdbId: 46738 })
      .mockResolvedValueOnce({ status: 'exists', type: 'movie', tmdbId: 46738, slug: 'incendies' });
    const { invalidateQueries } = renderTile();

    pressTile();

    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося додати «Пожежі».');
    expect(invalidateQueries).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: uk.common.retry }));

    await waitFor(() => expect(push).toHaveBeenCalledWith('/movies/incendies'));
    expect(importMedia).toHaveBeenCalledTimes(2);
  });

  it('closes on failure without opening anything', async () => {
    importMedia.mockResolvedValue({ status: 'not_found', type: 'movie', tmdbId: 46738 });
    renderTile();

    pressTile();
    fireEvent.click(await screen.findByRole('button', { name: uk.common.close }));

    await waitFor(() => expect(screen.queryByRole('alert')).not.toBeInTheDocument());
    expect(push).not.toHaveBeenCalled();
  });

  describe('cancelling', () => {
    beforeEach(() => jest.useFakeTimers());

    afterEach(() => jest.useRealTimers());

    it('stops polling and stays on the person page', async () => {
      importMedia.mockResolvedValue({
        status: 'importing',
        type: 'movie',
        tmdbId: 46738,
        jobId: 'job-1',
      });
      getImportStatus.mockResolvedValue({ status: 'ready', slug: 'incendies' });
      renderTile();

      pressTile();
      fireEvent.click(await screen.findByRole('button', { name: uk.titleImport.cancel }));
      await act(async () => {
        await jest.advanceTimersByTimeAsync(5000);
      });

      expect(screen.queryByRole('status')).not.toBeInTheDocument();
      expect(getImportStatus).not.toHaveBeenCalled();
      expect(push).not.toHaveBeenCalled();
    });
  });
});

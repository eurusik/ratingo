import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { I18nProvider as AriaI18nProvider } from '@heroui/react';
import { ToastProvider } from '@heroui/react/toast';
import { useAuth } from '@ratingo/web-core/auth';
import { libraryApi, type UserMediaState, type Viewing } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { onUndoOutdated } from '@/shared/lib';
import { MyViewings } from './my-viewings';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  libraryApi: {
    getViewerMarks: jest.fn(),
    getMediaState: jest.fn(),
    getViewings: jest.fn(),
    addViewing: jest.fn(),
    changeViewingDate: jest.fn(),
    removeViewing: jest.fn(),
  },
}));

const DUNE = { mediaItemId: 'dune-id', type: 'movie', title: 'Дюна' } as const;
const FIRST: Viewing = {
  id: 'first',
  number: 1,
  watchedAt: new Date(2025, 1, 14, 20).toISOString(),
  dateKnown: true,
};
const SECOND: Viewing = {
  id: 'second',
  number: 2,
  watchedAt: new Date(2026, 10, 3, 20).toISOString(),
  dateKnown: true,
};

const ANDOR = { mediaItemId: 'andor-id', type: 'show', title: 'Андор' } as const;

function renderViewings(
  viewings: Viewing[],
  state: UserMediaState['state'] | null = 'completed',
  media: typeof DUNE | typeof ANDOR = DUNE,
) {
  jest.mocked(libraryApi.getViewings).mockResolvedValue(viewings);
  jest
    .mocked(libraryApi.getMediaState)
    .mockResolvedValue(state && ({ state, rating: null } as UserMediaState));
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: 60_000 } },
  });
  render(
    <QueryClientProvider client={queryClient}>
      <AriaI18nProvider locale="uk">
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <MyViewings media={media} />
          <ToastProvider />
        </I18nProvider>
      </AriaI18nProvider>
    </QueryClientProvider>,
  );
}

const rows = () => within(screen.getByRole('region', { name: 'Мої перегляди' }));
const rowTexts = () =>
  rows()
    .getAllByRole('listitem')
    .map((row) => row.textContent);

async function openRow(name: RegExp) {
  fireEvent.click(await screen.findByRole('button', { name }));
  const dialog = await screen.findByRole('dialog');
  await within(dialog).findByRole('grid');
  return within(dialog);
}

describe('MyViewings', () => {
  beforeEach(() => {
    jest
      .mocked(useAuth)
      .mockReturnValue({ isAuthenticated: true, isLoading: false } as ReturnType<typeof useAuth>);
    jest.mocked(libraryApi.getViewerMarks).mockResolvedValue({});
  });

  afterEach(() => jest.clearAllMocks());

  it('lists the viewings with their dates', async () => {
    renderViewings([SECOND, FIRST]);

    await screen.findByText('2-й перегляд');
    expect(rowTexts()).toEqual([
      expect.stringContaining('2-й перегляд3 листопада 2026'),
      expect.stringContaining('1-й перегляд14 лютого 2025'),
    ]);
  });

  it('asks for nothing and shows nothing for a movie that is not watched', async () => {
    renderViewings([], 'planned');

    await waitFor(() => expect(libraryApi.getMediaState).toHaveBeenCalled());
    expect(libraryApi.getViewings).not.toHaveBeenCalled();
    expect(screen.queryByText('Мої перегляди')).not.toBeInTheDocument();
  });

  it('saves a day picked in the calendar as noon of that day', async () => {
    const moved = { ...SECOND, watchedAt: new Date(2026, 10, 9, 12).toISOString() };
    jest.mocked(libraryApi.changeViewingDate).mockResolvedValue([moved, FIRST]);
    renderViewings([SECOND, FIRST]);
    const dialog = await openRow(/2-й перегляд/);
    jest.mocked(libraryApi.getViewings).mockResolvedValue([moved, FIRST]);

    fireEvent.click(dialog.getByRole('button', { name: /\s9 листопада/ }));
    fireEvent.click(dialog.getByRole('button', { name: 'Зберегти' }));

    await waitFor(() =>
      expect(libraryApi.changeViewingDate).toHaveBeenCalledWith(
        'dune-id',
        'second',
        moved.watchedAt,
      ),
    );
    expect(await screen.findByText('9 листопада 2026 р.')).toBeInTheDocument();
  });

  it('sends nothing when a known date stays the same', async () => {
    renderViewings([FIRST]);
    const dialog = await openRow(/1-й перегляд/);

    fireEvent.click(dialog.getByRole('button', { name: 'Зберегти' }));

    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(libraryApi.changeViewingDate).not.toHaveBeenCalled();
  });

  it('asks for the date of a viewing without one and lets the viewer confirm it', async () => {
    jest.mocked(libraryApi.changeViewingDate).mockResolvedValue([FIRST]);
    renderViewings([{ ...FIRST, dateKnown: false }]);
    const dialog = await openRow(/1-й перегляд.*Вказати дату/);
    jest.mocked(libraryApi.getViewings).mockResolvedValue([FIRST]);

    fireEvent.click(dialog.getByRole('button', { name: 'Зберегти' }));

    await waitFor(() => expect(libraryApi.changeViewingDate).toHaveBeenCalled());
    expect(await screen.findByText(/14 лютого 2025/)).toBeInTheDocument();
  });

  it('does not offer to delete the only viewing', async () => {
    renderViewings([FIRST]);
    const dialog = await openRow(/1-й перегляд/);

    expect(dialog.queryByRole('button', { name: 'Видалити перегляд' })).not.toBeInTheDocument();
  });

  it('deletes a viewing and puts it back with its own date on undo', async () => {
    const undated = { ...FIRST, dateKnown: false };
    jest.mocked(libraryApi.removeViewing).mockResolvedValue([{ ...SECOND, number: 1 }]);
    jest.mocked(libraryApi.addViewing).mockResolvedValue([SECOND, undated]);
    renderViewings([SECOND, undated]);
    const dialog = await openRow(/1-й перегляд/);

    fireEvent.click(dialog.getByRole('button', { name: 'Видалити перегляд' }));

    await waitFor(() => expect(libraryApi.removeViewing).toHaveBeenCalledWith('dune-id', 'first'));
    jest.mocked(libraryApi.getViewings).mockResolvedValue([SECOND, undated]);
    fireEvent.click(await screen.findByRole('button', { name: 'Скасувати' }));

    await waitFor(() =>
      expect(libraryApi.addViewing).toHaveBeenCalledWith('dune-id', 'first', {
        watchedAt: FIRST.watchedAt,
        dateKnown: false,
      }),
    );
    expect(await screen.findByText('Вказати дату')).toBeInTheDocument();
  });

  it('takes the undo away when another viewing is opened, so it covers no button', async () => {
    jest.mocked(libraryApi.removeViewing).mockResolvedValue([FIRST]);
    renderViewings([SECOND, FIRST]);
    const dialog = await openRow(/2-й перегляд/);
    fireEvent.click(dialog.getByRole('button', { name: 'Видалити перегляд' }));
    await screen.findByRole('button', { name: 'Скасувати' });

    await openRow(/1-й перегляд/);

    await waitFor(() => expect(screen.queryByText('Скасувати')).not.toBeInTheDocument());
  });

  it('takes back the undo of an earlier change when a viewing is deleted', async () => {
    jest.mocked(libraryApi.removeViewing).mockResolvedValue([FIRST]);
    const dropUndo = jest.fn();
    const stopListening = onUndoOutdated(DUNE.mediaItemId, dropUndo);
    renderViewings([SECOND, FIRST]);
    const dialog = await openRow(/2-й перегляд/);

    fireEvent.click(dialog.getByRole('button', { name: 'Видалити перегляд' }));
    stopListening();

    expect(dropUndo).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(libraryApi.removeViewing).toHaveBeenCalledWith('dune-id', 'second'));
  });

  it('keeps the viewing and explains when deleting fails', async () => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(libraryApi.removeViewing).mockRejectedValue(new Error('offline'));
    renderViewings([SECOND, FIRST]);
    const dialog = await openRow(/2-й перегляд/);

    fireEvent.click(dialog.getByRole('button', { name: 'Видалити перегляд' }));

    expect(
      await screen.findByText('Не вдалося оновити перегляди. Спробуйте ще раз.'),
    ).toBeInTheDocument();
    expect(rowTexts()).toHaveLength(2);
  });

  it('lists the viewings of a show while it is watched again', async () => {
    renderViewings([SECOND, FIRST], 'watching', ANDOR);

    await screen.findByText('2-й перегляд');
    expect(rowTexts()).toHaveLength(2);
  });

  it.each([
    ['the first viewing', /1-й перегляд/, 0],
    ['a later viewing', /2-й перегляд/, 1],
  ])('decides about deleting %s of a show', async (_case, row, offers) => {
    renderViewings([SECOND, FIRST], 'completed', ANDOR);
    const dialog = await openRow(row);

    expect(dialog.queryAllByRole('button', { name: 'Видалити перегляд' })).toHaveLength(offers);
  });
});

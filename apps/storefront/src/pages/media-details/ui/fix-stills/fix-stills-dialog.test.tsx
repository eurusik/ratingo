import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ToastProvider, toast } from '@heroui/react';
import { ApiError, ErrorCode } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { forgetPublishedValues } from '@/entities/fix';
import { catalogApi, moderationApi, type ModeratedStill, type TitleStill } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { PageFootage } from '../page-footage';
import { FixStillsDialog } from './fix-stills-dialog';

jest.mock('next/navigation', () => ({
  usePathname: () => '/movies/matrix',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn(), refresh: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  catalogApi: { getStills: jest.fn() },
  moderationApi: {
    getModeratedStills: jest.fn(),
    getFixContext: jest.fn(),
    publishStill: jest.fn(),
    revert: jest.fn(),
  },
}));

const pathOf = (number: number) => `/still-${number}.jpg`;
const pageStill = (number: number): TitleStill => ({
  path: pathOf(number),
  width: 3840,
  height: 2160,
  episode: null,
});
const still = (number: number, headSeq = 0): ModeratedStill => ({
  ...pageStill(number),
  headSeq,
  changedBy: null,
});
const siteHas = (shown: ModeratedStill[], hidden: ModeratedStill[] = []) =>
  jest.mocked(moderationApi.getModeratedStills).mockResolvedValue({ shown, hidden });
const accept = () =>
  jest.mocked(moderationApi.publishStill).mockResolvedValue({
    change: { field: 'media.stills', revisionId: 'change-1', seq: 9 },
  });
const refuse = (code: ErrorCode) =>
  jest
    .mocked(moderationApi.publishStill)
    .mockRejectedValueOnce(new ApiError(code, 409, 'Refused', {}));
const signIn = (canModerate: boolean) =>
  jest.mocked(useAuth).mockReturnValue({
    user: { id: 'nadia' },
    isAuthenticated: true,
    canModerate,
    refreshUser: jest.fn(),
  } as unknown as ReturnType<typeof useAuth>);

const onBack = jest.fn();

function openPage(content: React.ReactNode) {
  return render(
    <QueryClientProvider
      client={
        new QueryClient({
          defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
        })
      }
    >
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {content}
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
}
const openList = () =>
  openPage(
    <FixStillsDialog
      place={{ mediaItemId: 'movie' }}
      title="Матриця"
      isOpen
      onBack={onBack}
      onClose={jest.fn()}
    />,
  );

const press = async (name: string | RegExp) =>
  fireEvent.click(await screen.findByRole('button', { name }));
const viewer = () => screen.findByRole('dialog', { name: 'Кадри: Матриця' });
const openMenu = async () =>
  fireEvent.click(await within(await viewer()).findByRole('button', { name: 'Дії з кадром' }));
const choose = async (name: string) => {
  await openMenu();
  fireEvent.click(await screen.findByRole('menuitem', { name }));
};

describe('hiding the stills of a title', () => {
  let refused: jest.SpyInstance;

  beforeEach(() => {
    localStorage.clear();
    refused = jest.spyOn(console, 'error').mockImplementation();
    signIn(true);
  });

  afterEach(() => {
    toast.clear();
    forgetPublishedValues();
    refused.mockRestore();
    jest.clearAllMocks();
  });

  it('hides a still from the viewer and stays on the next one', async () => {
    siteHas([still(1), still(2, 4), still(3)]);
    accept();
    openList();
    await press('Відкрити кадр 2');
    siteHas([still(1), still(3)], [still(2, 9)]);
    await choose('Сховати кадр');

    expect(await within(await viewer()).findByText('2 з 2')).toBeInTheDocument();
    expect(await screen.findByText('Кадр сховано')).toBeInTheDocument();
    expect(moderationApi.publishStill).toHaveBeenCalledWith({
      clientKey: expect.any(String),
      mediaItemId: 'movie',
      path: pathOf(2),
      isHidden: true,
      expectedHeadSeq: 4,
    });
  });

  it.each([
    ['offers a picture of a movie as the backdrop', null, 1],
    ['does not offer a still of an episode as the backdrop', { seasonNumber: 1, number: 2 }, 0],
  ])('%s', async (_, episode, offers) => {
    siteHas([{ ...still(1), episode }]);
    openList();
    await press('Відкрити кадр 1');
    await openMenu();
    expect(await screen.findByRole('menuitem', { name: 'Сховати кадр' })).toBeInTheDocument();
    expect(screen.queryAllByRole('menuitem', { name: 'Поставити фоном' })).toHaveLength(offers);
  });

  it('takes the hiding back with the toast', async () => {
    siteHas([still(1), still(2)]);
    accept();
    openList();
    await press('Відкрити кадр 1');
    siteHas([still(2)], [still(1, 9)]);
    await choose('Сховати кадр');
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    const undo = await screen.findByRole('button', { name: 'Повернути як було' });
    siteHas([still(1, 10), still(2)]);
    fireEvent.click(undo);

    expect(await within(await viewer()).findByText('2 з 2')).toBeInTheDocument();
    expect(moderationApi.revert).toHaveBeenCalledWith('change-1', { expectedHeadSeq: 9 });
  });

  it('closes the viewer with the last still and says that the tab is gone', async () => {
    siteHas([still(1)]);
    accept();
    openList();
    await press('Відкрити кадр 1');
    siteHas([], [still(1, 9)]);
    await choose('Сховати кадр');

    expect(await screen.findByText(/^Усі кадри сховано/)).toBeInTheDocument();
    expect(screen.queryByRole('dialog', { name: 'Кадри: Матриця' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Відкрити схований кадр 1' })).toBeInTheDocument();
  });

  it('brings a hidden still back', async () => {
    siteHas([still(1)], [still(2, 3)]);
    accept();
    openList();
    await press('Відкрити схований кадр 1');
    siteHas([still(1), still(2, 9)]);
    await choose('Повернути кадр');

    expect(await screen.findByRole('button', { name: 'Відкрити кадр 2' })).toBeInTheDocument();
    expect(await screen.findByText('Кадр повернуто')).toBeInTheDocument();
    expect(moderationApi.publishStill).toHaveBeenCalledWith(
      expect.objectContaining({ path: pathOf(2), isHidden: false, expectedHeadSeq: 3 }),
    );
  });

  it.each([
    [ErrorCode.HISTORY_CHANGED, 'Список кадрів щойно змінили'],
    [ErrorCode.INVALID_FIX_VALUE, 'Цього кадру вже немає'],
    [ErrorCode.VALIDATION_ERROR, 'Не вдалося змінити кадр. Спробуйте ще раз.'],
    [ErrorCode.MODERATION_ACCESS_REQUIRED, 'Ховати й повертати кадри вже не можна'],
  ])('puts the still back after %s', async (code, message) => {
    siteHas([still(1), still(2)]);
    refuse(code);
    openList();
    await press('Відкрити кадр 1');
    await choose('Сховати кадр');

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(await within(await viewer()).findByText(/ з 2$/)).toBeInTheDocument();
  });

  it('says that there is nothing yet', async () => {
    siteHas([]);
    openList();
    expect(await screen.findByText(/^Тут будуть кадри/)).toBeInTheDocument();
  });

  it('offers a retry when the list did not come', async () => {
    jest.mocked(moderationApi.getModeratedStills).mockRejectedValueOnce(new Error('offline'));
    openList();
    expect(await screen.findByText('Не вдалося завантажити кадри')).toBeInTheDocument();

    siteHas([still(1)]);
    await press('Спробувати ще раз');
    expect(await screen.findByRole('button', { name: 'Відкрити кадр 1' })).toBeInTheDocument();
  });

  it('keeps the list for a person who is not a moderator any more, without actions', async () => {
    siteHas([still(1)]);
    signIn(false);
    openList();
    expect(await screen.findByText('Ховати й повертати кадри вже не можна')).toBeInTheDocument();
    expect(moderationApi.getModeratedStills).not.toHaveBeenCalled();
  });

  it('drops a hidden still from the page at once', async () => {
    siteHas([still(1), still(2), still(3)]);
    accept();
    openPage(
      <PageFootage
        mediaItemId="movie"
        type="movie"
        slug="matrix"
        title="Матриця"
        pageTrailers={[]}
        stills={{ total: 3, items: [1, 2, 3].map(pageStill) }}
      />,
    );
    await press('Відкрити кадр 1');
    siteHas([still(2), still(3)], [still(1, 9)]);
    await choose('Сховати кадр');
    fireEvent.click(within(await viewer()).getByRole('button', { name: 'Закрити' }));

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /^Відкрити кадр/ })).toHaveLength(2),
    );
    expect(catalogApi.getStills).not.toHaveBeenCalled();
  });

  it('gives no menu to a person who only watches', async () => {
    signIn(false);
    openPage(
      <PageFootage
        mediaItemId="movie"
        type="movie"
        slug="matrix"
        title="Матриця"
        pageTrailers={[]}
        stills={{ total: 1, items: [pageStill(1)] }}
      />,
    );
    await press('Відкрити кадр 1');
    expect(
      within(await viewer()).queryByRole('button', { name: 'Дії з кадром' }),
    ).not.toBeInTheDocument();
    expect(moderationApi.getModeratedStills).not.toHaveBeenCalled();
  });
});

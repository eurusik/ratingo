import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { forgetPublishedValues } from '@/entities/fix';
import {
  moderationApi,
  type ModeratedTrailer,
  type TitleTrailers,
  type TrailerLookup,
} from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { FixTitleDialog } from '../fix-title-dialog';
import { PageFootage } from '../page-footage';

jest.mock('next/navigation', () => ({
  usePathname: () => '/movies/matrix',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: {
    getFixContext: jest.fn(),
    getTitleTrailers: jest.fn(),
    lookUpTrailer: jest.fn(),
    publishTrailer: jest.fn(),
    revert: jest.fn(),
  },
}));

const LINK = 'https://youtu.be/newtrailer1';
const MOVIE = { mediaItemId: 'movie', type: 'movie' as const, title: 'Матриця' };

const trailer = (key: string, changes: Partial<ModeratedTrailer> = {}): ModeratedTrailer => ({
  key,
  name: `Трейлер ${key}`,
  language: 'uk',
  isAdded: false,
  isEdited: false,
  changedBy: null,
  headSeq: 0,
  ...changes,
});
const siteWith = (shown: ModeratedTrailer[], hidden: ModeratedTrailer[] = []): TitleTrailers => ({
  shown,
  hidden,
  limit: 6,
  originalLanguage: 'en',
  blockedLanguages: ['ru'],
});
const siteHas = (trailers: TitleTrailers) =>
  jest.mocked(moderationApi.getTitleTrailers).mockResolvedValue(trailers);
const saves = (trailers: TitleTrailers) => {
  siteHas(trailers);
  jest.mocked(moderationApi.publishTrailer).mockResolvedValue({
    change: { field: 'media.videos', revisionId: 'change-1', seq: 7 },
    trailers,
  });
};
const refuses = (code: string, details?: unknown) =>
  jest
    .mocked(moderationApi.publishTrailer)
    .mockRejectedValueOnce(new ApiError(code, 409, 'Refused', details));
const youtubeKnows = (changes: Partial<TrailerLookup> = {}) =>
  jest.mocked(moderationApi.lookUpTrailer).mockResolvedValue({
    key: 'newtrailer1',
    name: 'Офіційний трейлер',
    language: null,
    status: 'new',
    headSeq: 0,
    ...changes,
  });

describe('the trailers of a title', () => {
  const onClose = jest.fn();
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const dialog = () => within(screen.getByRole('dialog'));
  const page = () => within(screen.getByTestId('page'));

  const openTrailers = async () => {
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
          })
        }
      >
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <FixTitleDialog media={MOVIE} isOpen onClose={onClose} onFixMore={jest.fn()} />
          <div data-testid="page">
            <PageFootage
              mediaItemId="movie"
              type="movie"
              slug="matrix"
              title="Матриця"
              stills={{ total: 0, items: [] }}
              pageTrailers={[{ key: 'a', title: 'Трейлер зі сторінки', language: 'uk' }]}
            />
          </div>
          <ToastProvider />
        </I18nProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /^Трейлери/ })).toBeEnabled());
    press(/^Трейлери/);
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Додати трейлер' })).toBeInTheDocument(),
    );
  };
  const paste = (link: string) =>
    fireEvent.change(screen.getByRole('textbox', { name: 'Посилання на YouTube' }), {
      target: { value: link },
    });
  const startAdding = async (link = LINK) => {
    await openTrailers();
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Додати трейлер' })).toBeEnabled(),
    );
    press('Додати трейлер');
    await screen.findByRole('textbox', { name: 'Посилання на YouTube' });
    paste(link);
  };
  const pickLanguage = async (name: string) => {
    press(/^Якою мовою говорять/);
    await screen.findByRole('searchbox', { name: 'Знайти мову' });
    press(name);
    await screen.findByRole('textbox', { name: 'Назва' });
  };
  const sentRequest = () => jest.mocked(moderationApi.publishTrailer).mock.calls[0]?.[0];

  beforeEach(() => {
    Element.prototype.animate = jest.fn(
      () => ({ pause: jest.fn(), play: jest.fn() }) as unknown as Animation,
    );
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(useAuth).mockReturnValue({
      user: { id: 'nadia' },
      isAuthenticated: true,
      canModerate: true,
      refreshUser: jest.fn(),
    } as never);
    jest.mocked(moderationApi.getFixContext).mockResolvedValue({
      anchor: null,
      texts: [],
      pictures: [],
      trailerCount: 2,
      facts: [],
      usCertification: null,
    });
  });

  afterEach(() => {
    act(() => {
      forgetPublishedValues();
      toast.clear();
    });
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  describe('the list', () => {
    it('shows what is on the page and what is hidden', async () => {
      siteHas(siteWith([trailer('a')], [trailer('b', { language: 'en' })]));
      await openTrailers();

      expect(await screen.findByRole('button', { name: /^Трейлер a.*Українська/ })).toBeEnabled();
      expect(screen.getByRole('button', { name: 'Показати: Трейлер b' })).toBeEnabled();
      expect(dialog().getByRole('heading', { name: /^Сховані/ })).toHaveTextContent('1');
    });

    it('invites to add the first one', async () => {
      siteHas(siteWith([]));
      await openTrailers();

      expect(await screen.findByText('Трейлерів ще немає')).toBeInTheDocument();
    });

    it('offers a hidden one when the page is empty', async () => {
      siteHas(siteWith([], [trailer('b')]));
      await openTrailers();

      expect(await screen.findByText('На сторінці трейлерів немає')).toBeInTheDocument();
    });

    it('explains why a full page takes no more', async () => {
      siteHas(
        siteWith(
          ['1', '2', '3', '4', '5', '6'].map((key) => trailer(key)),
          [trailer('b')],
        ),
      );
      await openTrailers();

      expect(await screen.findByText(/вміщується шість трейлерів/)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Додати трейлер' })).toBeDisabled();
      expect(screen.getByRole('button', { name: 'Показати: Трейлер b' })).toBeDisabled();
    });

    it('offers to load again when it did not come', async () => {
      jest.mocked(moderationApi.getTitleTrailers).mockRejectedValueOnce(new Error('offline'));
      await openTrailers();
      expect(await screen.findByText('Не вдалося завантажити трейлери')).toBeInTheDocument();

      siteHas(siteWith([trailer('a')]));
      press('Спробувати ще раз');
      expect(await screen.findByText('Трейлер a')).toBeInTheDocument();
    });
  });

  describe('switching', () => {
    it('shows a hidden trailer at once and takes it back', async () => {
      siteHas(siteWith([trailer('a')], [trailer('b', { headSeq: 3 })]));
      await openTrailers();
      let answer: (value: never) => void = () => {};
      jest
        .mocked(moderationApi.publishTrailer)
        .mockReturnValue(new Promise((resolve) => (answer = resolve)));
      fireEvent.click(await screen.findByRole('button', { name: 'Показати: Трейлер b' }));

      expect(await screen.findByRole('button', { name: /^Трейлер b/ })).toBeInTheDocument();
      expect(sentRequest()).toEqual({
        clientKey: expect.any(String),
        mediaItemId: 'movie',
        key: 'b',
        expectedHeadSeq: 3,
        action: 'show',
      });
      const trailers = siteWith([trailer('a'), trailer('b', { headSeq: 4 })]);
      siteHas(trailers);
      await act(async () =>
        answer({
          change: { field: 'media.videos', revisionId: 'change-1', seq: 4 },
          trailers,
        } as never),
      );
      expect(await page().findByText('Трейлер b')).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();

      jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
      siteHas(siteWith([trailer('a')], [trailer('b', { headSeq: 5 })]));
      fireEvent.click(await screen.findByRole('button', { name: 'Повернути як було' }));
      expect(
        await screen.findByRole('button', { name: 'Показати: Трейлер b' }),
      ).toBeInTheDocument();
      expect(moderationApi.revert).toHaveBeenCalledWith('change-1', { expectedHeadSeq: 4 });
      await waitFor(() => expect(page().queryByText('Трейлер b')).not.toBeInTheDocument());
    });

    it.each([
      ['HISTORY_CHANGED', undefined, 'Трейлер щойно змінили'],
      ['INVALID_FIX_VALUE', { problem: 'trailer_unknown' }, 'Цього трейлера вже немає'],
      ['INTERNAL_ERROR', undefined, 'Не вдалося змінити трейлер. Спробуйте ще раз.'],
    ])('puts the trailer back after %s', async (code, details, message) => {
      siteHas(siteWith([trailer('a')], [trailer('b')]));
      await openTrailers();
      refuses(code, details);
      fireEvent.click(await screen.findByRole('button', { name: 'Показати: Трейлер b' }));

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Показати: Трейлер b' })).toBeEnabled();
      expect(page().getByText('Трейлер зі сторінки')).toBeInTheDocument();
    });
  });

  it('does not ask to try again when the person is no longer a moderator', async () => {
    siteHas(siteWith([trailer('a'), trailer('b')]));
    await openTrailers();
    refuses('MODERATION_ACCESS_REQUIRED');
    fireEvent.click(await screen.findByRole('button', { name: 'Дії: Трейлер a' }));
    fireEvent.click(await screen.findByRole('menuitem', { name: 'Сховати' }));

    await waitFor(() => expect(moderationApi.publishTrailer).toHaveBeenCalled());
    await waitFor(() =>
      expect(screen.getByRole('button', { name: 'Дії: Трейлер a' })).toBeInTheDocument(),
    );
    await act(async () => {});
    expect(screen.queryByText(/Не вдалося змінити трейлер/)).not.toBeInTheDocument();
  });

  describe('a new trailer', () => {
    beforeEach(() => siteHas(siteWith([trailer('a')])));

    it('is found by its link, named, given a language and published', async () => {
      youtubeKnows();
      await startAdding(`  ${LINK}  `);
      const name = await screen.findByRole('textbox', { name: 'Назва' });
      expect(name).toHaveValue('Офіційний трейлер');
      expect(moderationApi.lookUpTrailer).toHaveBeenCalledWith('movie', LINK, expect.anything());
      expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeDisabled();

      await pickLanguage('Німецька');
      fireEvent.change(screen.getByRole('textbox', { name: 'Назва' }), {
        target: { value: ' Трейлер німецькою ' },
      });
      saves(siteWith([trailer('a'), trailer('newtrailer1', { name: 'Трейлер німецькою' })]));
      press('Опублікувати');

      await waitFor(() =>
        expect(dialog().getByRole('button', { name: /^Трейлер німецькою/ })).toBeInTheDocument(),
      );
      expect(sentRequest()).toEqual({
        clientKey: expect.any(String),
        mediaItemId: 'movie',
        key: 'newtrailer1',
        expectedHeadSeq: 0,
        action: 'add',
        name: 'Трейлер німецькою',
        language: 'de',
      });
      expect(page().getByText('Трейлер німецькою')).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it.each([
      ['not_youtube_link', /Це не відео з YouTube/],
      ['no_video_in_link', /Це не відео з YouTube/],
      ['video_unavailable', /Це відео видалили або заборонили/],
    ])('explains a bad link: %s', async (problem, message) => {
      jest
        .mocked(moderationApi.lookUpTrailer)
        .mockRejectedValue(new ApiError('INVALID_FIX_VALUE', 400, 'Bad link', { problem }));
      await startAdding('https://example.com');

      expect(await screen.findByText(message)).toBeInTheDocument();
      expect(screen.queryByRole('textbox', { name: 'Назва' })).not.toBeInTheDocument();
    });

    it('can be checked again when YouTube did not answer', async () => {
      jest
        .mocked(moderationApi.lookUpTrailer)
        .mockRejectedValueOnce(new ApiError('EXTERNAL_API_ERROR', 502, 'Down'));
      await startAdding();
      expect(await screen.findByText(/Не вдалося перевірити відео/)).toBeInTheDocument();

      youtubeKnows({ language: 'uk' });
      press('Спробувати ще раз');
      expect(await screen.findByRole('textbox', { name: 'Назва' })).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeEnabled();
    });

    it('is not added twice', async () => {
      youtubeKnows({ status: 'shown' });
      await startAdding();

      expect(await screen.findByText('Цей трейлер уже є на сторінці')).toBeInTheDocument();
      expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeDisabled();
    });

    it('is returned to the page when it was hidden before', async () => {
      youtubeKnows({ status: 'hidden', headSeq: 2 });
      await startAdding();
      expect(await screen.findByText('Цей трейлер сховали раніше')).toBeInTheDocument();

      saves(siteWith([trailer('a'), trailer('newtrailer1')]));
      press('Показати на сторінці');
      await waitFor(() =>
        expect(sentRequest()).toMatchObject({
          key: 'newtrailer1',
          action: 'show',
          expectedHeadSeq: 2,
        }),
      );
      expect(await dialog().findByText('Трейлер newtrailer1')).toBeInTheDocument();
    });

    it('keeps what was typed when publishing fails', async () => {
      youtubeKnows({ language: 'uk' });
      await startAdding();
      fireEvent.change(await screen.findByRole('textbox', { name: 'Назва' }), {
        target: { value: 'Моя назва' },
      });
      jest.mocked(moderationApi.publishTrailer).mockRejectedValueOnce(new Error('offline'));
      press('Опублікувати');

      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(screen.getByRole('textbox', { name: 'Назва' })).toHaveValue('Моя назва');
      const firstKey = sentRequest()?.clientKey;
      saves(siteWith([trailer('a'), trailer('newtrailer1', { name: 'Моя назва' })]));
      press('Опублікувати');
      expect(await dialog().findByRole('button', { name: /^Моя назва/ })).toBeInTheDocument();
      expect(jest.mocked(moderationApi.publishTrailer).mock.calls[1]?.[0].clientKey).toBe(firstKey);
    });

    it('asks before it throws away what was found', async () => {
      youtubeKnows();
      await startAdding();
      await screen.findByRole('textbox', { name: 'Назва' });
      press('Назад');

      expect(await screen.findByText('Скинути зміни?')).toBeInTheDocument();
      press('Скинути');
      expect(await screen.findByRole('button', { name: /^Трейлер a/ })).toBeInTheDocument();
    });

    it('can be marked as another language when the search finds none', async () => {
      youtubeKnows();
      await startAdding();
      await screen.findByRole('textbox', { name: 'Назва' });
      press(/^Якою мовою говорять/);
      fireEvent.change(await screen.findByRole('searchbox', { name: 'Знайти мову' }), {
        target: { value: 'клінгонська' },
      });
      expect(await screen.findByText('Такої мови не знайшли')).toBeInTheDocument();
      press('Інша мова');

      expect(
        await screen.findByRole('button', { name: /^Якою мовою говорять.*Інша мова/ }),
      ).toBeInTheDocument();
    });
  });

  describe('editing', () => {
    const startEditing = async () => {
      siteHas(siteWith([trailer('a', { headSeq: 2 })]));
      await openTrailers();
      fireEvent.click(await screen.findByRole('button', { name: /^Трейлер a/ }));
      return screen.findByRole('textbox', { name: 'Назва' });
    };

    it('publishes only when something has changed', async () => {
      const name = await startEditing();
      expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeDisabled();
      fireEvent.change(name, { target: { value: '   ' } });
      expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeDisabled();

      fireEvent.change(name, { target: { value: 'Тизер' } });
      saves(siteWith([trailer('a', { name: 'Тизер', headSeq: 3 })]));
      press('Опублікувати');

      expect(await dialog().findByRole('button', { name: /^Тизер/ })).toBeInTheDocument();
      expect(sentRequest()).toMatchObject({
        action: 'edit',
        name: 'Тизер',
        language: 'uk',
        expectedHeadSeq: 2,
      });
    });

    it('lets the person look again when somebody else was faster', async () => {
      const name = await startEditing();
      fireEvent.change(name, { target: { value: 'Тизер' } });
      refuses('HISTORY_CHANGED');
      siteHas(siteWith([trailer('a', { name: 'Чужа назва', headSeq: 3 })]));
      press('Опублікувати');

      expect(await screen.findByText(/щойно змінив хтось інший/)).toBeInTheDocument();
      expect(name).toHaveValue('Тизер');
      saves(siteWith([trailer('a', { name: 'Тизер', headSeq: 4 })]));
      press('Опублікувати');
      await waitFor(() =>
        expect(jest.mocked(moderationApi.publishTrailer).mock.calls[1]?.[0]).toMatchObject({
          expectedHeadSeq: 3,
        }),
      );
      await dialog().findByRole('button', { name: /^Тизер/ });
    });

    it('returns to the list when the trailer is gone', async () => {
      const name = await startEditing();
      fireEvent.change(name, { target: { value: 'Тизер' } });
      refuses('INVALID_FIX_VALUE', { problem: 'trailer_unknown' });
      siteHas(siteWith([]));
      press('Опублікувати');

      expect(await screen.findByText('Цього трейлера вже немає')).toBeInTheDocument();
      expect(await screen.findByText('Трейлерів ще немає')).toBeInTheDocument();
    });
  });
});

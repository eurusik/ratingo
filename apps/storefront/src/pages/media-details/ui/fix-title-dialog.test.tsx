import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { forgetPublishedValues, usePublishedPicture } from '@/entities/fix';
import {
  moderationApi,
  type FixContext,
  type FixablePicture,
  type FixableText,
  type ImageUrls,
  type TitleImage,
} from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { FixTitleDialog } from './fix-title-dialog';

jest.mock('next/navigation', () => ({
  usePathname: () => '/movies/matrix',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: {
    getFixContext: jest.fn(),
    getTitleImages: jest.fn(),
    getModeratedStills: jest.fn(),
    publish: jest.fn(),
    revert: jest.fn(),
  },
}));

const MOVIE = { mediaItemId: 'movie', type: 'movie' as const, title: 'Матриця' };
const NO_TEXT = 'zxx';

const urls = (path: string): ImageUrls => {
  const at = (size: string) => `https://image.tmdb.org/t/p/${size}${path}`;
  return {
    thumb: at('w154'),
    small: at('w342'),
    medium: at('w500'),
    large: at('w780'),
    original: at('original'),
  };
};
const text = (field: FixableText['field'], value: string): FixableText => ({
  field,
  text: value,
  sourceText: value,
  isOurs: false,
  canClear: false,
  maxLength: 150,
  changedBy: null,
});
const picture = (
  field: FixablePicture['field'],
  path: string | null,
  changes: Partial<FixablePicture> = {},
): FixablePicture => ({
  field,
  path,
  image: path ? urls(path) : null,
  isOurs: false,
  changedBy: null,
  ...changes,
});
const byOksana = {
  isOurs: true,
  changedBy: { username: 'oksana', changedAt: '2026-12-28T10:00:00.000Z' },
};
const TEXTS = [text('media.title', 'Матриця'), text('media.overview', 'Нео прокидається')];
const siteHas = (pictures: FixablePicture[], texts: FixableText[] = TEXTS) =>
  jest.mocked(moderationApi.getFixContext).mockResolvedValueOnce({
    anchor: null,
    texts,
    pictures,
    trailerCount: 0,
    facts: [],
    usCertification: null,
  } satisfies FixContext);
const siteHasPoster = (path: string | null, changes?: Partial<FixablePicture>) =>
  siteHas([picture('media.posterPath', path, changes), picture('media.backdropPath', '/b.jpg')]);
const found = (path: string, language: string | null): TitleImage => ({
  path,
  image: urls(path),
  language,
  width: 2000,
  height: 3000,
});
const POSTERS = [
  found('/old.jpg', 'en'),
  found('/uk.jpg', 'uk'),
  found('/en.jpg', 'en'),
  found('/bare.jpg', NO_TEXT),
];
const tmdbHas = (tmdb: TitleImage[], hasTmdbFailed = false) =>
  jest.mocked(moderationApi.getTitleImages).mockResolvedValue({
    current: null,
    currentMobile: null,
    own: [],
    tmdb,
    hasTmdbFailed,
    canUpload: false,
    originalLanguage: 'en',
    blockedLanguages: ['ru'],
  });
const refuse = (code: string, details?: unknown) =>
  jest
    .mocked(moderationApi.publish)
    .mockRejectedValueOnce(new ApiError(code, 409, 'Refused', details));
const accept = () =>
  jest.mocked(moderationApi.publish).mockResolvedValue({
    changes: [{ field: 'media.posterPath', revisionId: 'change-1', seq: 7 }],
  });
const sentRequest = (call: number) => jest.mocked(moderationApi.publish).mock.calls[call]?.[0];

function PagePoster() {
  const pageUrl = urls('/old.jpg').medium;
  return (
    <p>На сторінці: {usePublishedPicture('movie', 'media.posterPath', pageUrl)(pageUrl, 'w500')}</p>
  );
}

describe('the list of what can be fixed about a title', () => {
  const onClose = jest.fn();
  const onFixMore = jest.fn();

  const openList = () =>
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
          })
        }
      >
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <FixTitleDialog media={MOVIE} isOpen onClose={onClose} onFixMore={onFixMore} />
          <PagePoster />
          <ToastProvider />
        </I18nProvider>
      </QueryClientProvider>,
    );
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const openPosters = async () => {
    openList();
    await waitFor(() => expect(screen.getByRole('button', { name: /^Постер/ })).toBeEnabled());
    press(/^Постер/);
    await screen.findByRole('dialog', { name: 'Постер' });
  };
  const pickUkrainian = async () => {
    fireEvent.click(
      await screen.findByRole('button', { name: 'Постер 1, Українська, 2000 × 3000' }),
    );
    await screen.findByText('Постер з TMDB');
  };

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(moderationApi.getModeratedStills).mockResolvedValue({ shown: [], hidden: [] });
    jest.mocked(useAuth).mockReturnValue({
      user: { id: 'nadia' },
      isAuthenticated: true,
      canModerate: true,
      refreshUser: jest.fn(),
    } as never);
  });

  afterEach(() => {
    act(() => {
      forgetPublishedValues();
      toast.clear();
    });
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('says what is on the site now and where it came from', async () => {
    siteHas([
      picture('media.posterPath', '/old.jpg'),
      picture('media.backdropPath', '/b.jpg', byOksana),
    ]);
    openList();

    expect(await screen.findByRole('button', { name: /^Назва.*Матриця/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Постер.*Узято з TMDB/ })).toBeEnabled();
    expect(screen.getByRole('button', { name: /^Фон.*Змінено .*, oksana/ })).toBeEnabled();
  });

  it('says that a title has no picture and still lets one be picked', async () => {
    siteHasPoster(null);
    openList();

    expect(await screen.findByRole('button', { name: /^Постер.*Немає/ })).toBeEnabled();
  });

  it('offers only what it can edit when the server knows more or less', async () => {
    siteHas([], [...TEXTS, text('media.fromTheFuture' as FixableText['field'], 'Невідоме')]);
    openList();

    await waitFor(() => expect(screen.getByRole('button', { name: /^Опис/ })).toBeEnabled());
    expect(within(screen.getByRole('dialog')).getAllByRole('listitem')).toHaveLength(5);
    expect(screen.queryByText('Невідоме')).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /^Постер/ })).not.toBeInTheDocument();
  });

  it('leads to the changes of this title and closes on the way', async () => {
    siteHasPoster('/old.jpg');
    openList();

    const changes = screen.getByRole('link', { name: /^Зміни/ });
    expect(changes).toHaveAttribute('href', '/moderation/titles/movie');
    fireEvent.click(changes);
    expect(onClose).toHaveBeenCalledTimes(1);
    await screen.findByText('Матриця');
  });

  it('offers to load everything again when it did not come', async () => {
    jest.mocked(moderationApi.getFixContext).mockRejectedValueOnce(new Error('offline'));
    openList();

    expect(await screen.findByText('Не вдалося завантажити текст')).toBeInTheDocument();
    siteHasPoster('/old.jpg');
    press('Спробувати ще раз');

    expect(await screen.findByText('Матриця')).toBeInTheDocument();
  });

  it('opens the form of a text and returns to the list', async () => {
    siteHasPoster('/old.jpg');
    openList();
    await waitFor(() => expect(screen.getByRole('button', { name: /^Опис/ })).toBeEnabled());
    press(/^Опис/);
    await screen.findByRole('textbox', { name: 'Опис' });
    press('Назад');

    await waitFor(() => expect(screen.queryByRole('textbox')).not.toBeInTheDocument());
    expect(onClose).not.toHaveBeenCalled();
  });

  describe('a poster from TMDB', () => {
    beforeEach(() => tmdbHas(POSTERS));

    it('is published after a look at it, shown on the page and can be taken back', async () => {
      siteHasPoster('/old.jpg');
      accept();
      jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
      await openPosters();
      await pickUkrainian();
      expect(moderationApi.publish).not.toHaveBeenCalled();
      press('Опублікувати');

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(sentRequest(0)).toEqual({
        clientKey: expect.any(String),
        mediaItemId: 'movie',
        changes: [{ field: 'media.posterPath', seen: '/old.jpg', value: '/uk.jpg' }],
      });
      expect(screen.getByText(`На сторінці: ${urls('/uk.jpg').medium}`)).toBeInTheDocument();

      fireEvent.click(await screen.findByRole('button', { name: 'Повернути як було' }));
      expect(
        await screen.findByText(`На сторінці: ${urls('/old.jpg').medium}`),
      ).toBeInTheDocument();
      expect(moderationApi.revert).toHaveBeenCalledWith('change-1', { expectedHeadSeq: 7 });
    });

    it('leads from the notice back to the list for one more fix', async () => {
      siteHasPoster('/old.jpg');
      accept();
      await openPosters();
      await pickUkrainian();
      press('Опублікувати');
      fireEvent.click(await screen.findByRole('button', { name: 'Виправити ще' }));

      expect(onFixMore).toHaveBeenCalledTimes(1);
      await waitFor(() => expect(screen.queryByText('Уже на сайті')).not.toBeInTheDocument());
      expect(moderationApi.revert).not.toHaveBeenCalled();
    });

    it('explains the rules without leaving the posters', async () => {
      siteHasPoster('/old.jpg');
      await openPosters();
      press('Правила. Яким має бути постер');
      const rules = await screen.findByRole('dialog', { name: 'Яким має бути постер' });
      expect(within(rules).getByText('Водяні знаки, рамки, саморобки')).toBeInTheDocument();
      fireEvent.click(within(rules).getByRole('button', { name: 'Закрити' }));

      await waitFor(() => expect(rules).not.toBeInTheDocument());
      expect(screen.getByRole('dialog', { name: 'Постер' })).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('shows the poster of the site first and does not offer it again', async () => {
      siteHasPoster('/old.jpg');
      await openPosters();

      expect(await screen.findByText('Зараз на сайті')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Постер \d/ })).toHaveLength(3);
    });

    it('names the language of the poster of the site in the list and in the preview', async () => {
      tmdbHas([found('/old.jpg', 'de'), found('/uk.jpg', 'uk')]);
      siteHasPoster('/old.jpg');
      await openPosters();
      expect(await screen.findByText('Німецька')).toBeInTheDocument();
      await pickUkrainian();

      expect(await screen.findByText('Німецька')).toBeInTheDocument();
      expect(screen.queryByRole('button', { name: /^Постер \d/ })).not.toBeInTheDocument();
    });

    it('filters by language and by posters without text', async () => {
      siteHasPoster('/old.jpg');
      await openPosters();
      fireEvent.click(await screen.findByRole('button', { name: 'Без тексту 1' }));
      expect(screen.getAllByRole('button', { name: /^Постер \d/ })).toHaveLength(1);
      expect(screen.queryByText('Зараз на сайті')).not.toBeInTheDocument();

      press('Мова постера');
      fireEvent.click(await screen.findByRole('button', { name: 'Англійська 2' }));
      expect(await screen.findByText('Зараз на сайті')).toBeInTheDocument();
      expect(screen.getAllByRole('button', { name: /^Постер \d/ })).toHaveLength(1);
      expect(screen.getByRole('button', { name: 'Мова постера: Англійська' })).toBeInTheDocument();
    });

    it('offers the language of the site even when TMDB has nothing in it', async () => {
      tmdbHas([found('/en.jpg', 'en')]);
      siteHasPoster('/old.jpg');
      await openPosters();
      fireEvent.click(await screen.findByRole('button', { name: 'Мова постера' }));
      fireEvent.click(await screen.findByRole('button', { name: 'Українська 0' }));

      expect(await screen.findByText('Постера цією мовою на TMDB немає')).toBeInTheDocument();
    });

    it('says that TMDB has none when the site has none either', async () => {
      tmdbHas([]);
      siteHasPoster(null);
      await openPosters();

      expect(await screen.findByText('Постерів на TMDB немає')).toBeInTheDocument();
    });

    it('offers to ask TMDB again when it did not answer', async () => {
      tmdbHas([], true);
      siteHasPoster('/old.jpg');
      await openPosters();
      expect(await screen.findByText('Не вдалося завантажити постери з TMDB')).toBeInTheDocument();

      tmdbHas(POSTERS);
      press('Спробувати ще раз');
      expect(await screen.findByText('Зараз на сайті')).toBeInTheDocument();
    });

    it('returns from the preview to the list of posters and then to the list of fields', async () => {
      siteHasPoster('/old.jpg');
      await openPosters();
      await pickUkrainian();
      press('Назад');
      expect(await screen.findByText('Зараз на сайті')).toBeInTheDocument();
      press('Назад');

      await waitFor(() =>
        expect(screen.queryByRole('dialog', { name: 'Постер' })).not.toBeInTheDocument(),
      );
      expect(onClose).not.toHaveBeenCalled();
    });

    it('says that TMDB has dropped the poster and lets another one be picked', async () => {
      siteHasPoster('/old.jpg');
      refuse('INVALID_FIX_VALUE', { field: 'media.posterPath', problem: 'image_unknown' });
      await openPosters();
      await pickUkrainian();
      press('Опублікувати');

      expect(await screen.findByRole('alert')).toHaveTextContent('на TMDB вже немає');
      expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeDisabled();
      expect(moderationApi.getTitleImages).toHaveBeenCalledTimes(2);
    });

    it('sends the same request again after a failure', async () => {
      siteHasPoster('/old.jpg');
      jest.mocked(moderationApi.publish).mockRejectedValueOnce(new TypeError('Failed to fetch'));
      await openPosters();
      await pickUkrainian();
      press('Опублікувати');
      expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося опублікувати');
      accept();
      press('Опублікувати');

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(sentRequest(1)).toEqual(sentRequest(0));
    });

    describe('when somebody else has changed it meanwhile', () => {
      const openConflict = async () => {
        siteHasPoster('/old.jpg');
        await openPosters();
        await pickUkrainian();
        refuse('VALUE_CHANGED');
        siteHasPoster('/hers.jpg', byOksana);
        tmdbHas([...POSTERS, found('/hers.jpg', 'de')]);
        press('Опублікувати');
        await screen.findByRole('heading', { name: 'Постер уже інший' });
      };

      it('shows who did it and publishes over what the person has now seen', async () => {
        await openConflict();
        expect(screen.getByText(/Зараз на сайті, oksana/)).toBeInTheDocument();
        expect(await screen.findByText('Німецька')).toBeInTheDocument();
        accept();
        press('Опублікувати мій');

        await waitFor(() => expect(onClose).toHaveBeenCalled());
        expect(sentRequest(1)?.changes).toEqual([
          { field: 'media.posterPath', seen: '/hers.jpg', value: '/uk.jpg' },
        ]);
      });

      it('leaves the poster of the site and shows it on the page', async () => {
        await openConflict();
        press('Лишити той, що на сайті');

        expect(onClose).toHaveBeenCalled();
        expect(screen.getByText(`На сторінці: ${urls('/hers.jpg').medium}`)).toBeInTheDocument();
      });

      it('returns to the posters to pick another one', async () => {
        await openConflict();
        press('Вибрати інший');

        expect(await screen.findByText('Зараз на сайті')).toBeInTheDocument();
      });
    });

    it('treats the same poster from another person as already published', async () => {
      siteHasPoster('/old.jpg');
      await openPosters();
      await pickUkrainian();
      refuse('VALUE_CHANGED');
      siteHasPoster('/uk.jpg', byOksana);
      press('Опублікувати');

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(screen.queryByRole('button', { name: 'Повернути як було' })).not.toBeInTheDocument();
    });
  });
});

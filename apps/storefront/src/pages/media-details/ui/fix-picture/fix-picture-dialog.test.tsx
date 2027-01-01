import {
  act,
  createEvent,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError, type UploadOptions } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { forgetPublishedValues } from '@/entities/fix';
import {
  moderationApi,
  type FixablePicture,
  type ImageUrls,
  type PictureFixField,
  type TitleImage,
  type TitleImages,
  type UploadedImage,
} from '@/shared/api';
import { DESKTOP_MEDIA_QUERY } from '@/shared/config';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { useMediaQuery } from '@/shared/lib';
import { FixTitleDialog } from '../fix-title-dialog';

jest.mock('next/navigation', () => ({
  usePathname: () => '/movies/matrix',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/lib', () => ({
  ...jest.requireActual('@/shared/lib'),
  useMediaQuery: jest.fn(),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: {
    getFixContext: jest.fn(),
    getTitleImages: jest.fn(),
    uploadImage: jest.fn(),
    publish: jest.fn(),
  },
}));

const OWN_PATH = `/own/p${'a'.repeat(32)}.jpg`;
const OTHER_OWN_PATH = `/own/p${'b'.repeat(32)}.jpg`;

const urls = (path: string): ImageUrls => ({
  thumb: path,
  small: path,
  medium: path,
  large: path,
  original: path,
});
const image = (path: string, language: string | null): TitleImage => ({
  path,
  image: urls(path),
  language,
  width: 2000,
  height: 3000,
});
const onSite = (field: PictureFixField, path: string): FixablePicture => ({
  field,
  path,
  image: urls(path),
  isOurs: false,
  changedBy: null,
});
const siteHasPoster = (path: string) =>
  jest.mocked(moderationApi.getFixContext).mockResolvedValue({
    anchor: null,
    texts: [],
    pictures: [onSite('media.posterPath', path), onSite('media.backdropPath', '/b.jpg')],
    trailerCount: 0,
    facts: [],
    usCertification: null,
  });
const found = (changes: Partial<TitleImages> = {}) =>
  jest.mocked(moderationApi.getTitleImages).mockResolvedValue({
    current: null,
    currentMobile: null,
    own: [],
    tmdb: [image('/uk.jpg', 'uk'), image('/en.jpg', 'en')],
    hasTmdbFailed: false,
    canUpload: true,
    originalLanguage: 'en',
    blockedLanguages: ['ru'],
    ...changes,
  });
const uploaded: UploadedImage = {
  ...image(OWN_PATH, null),
  width: 1400,
  height: 2000,
  wasCropped: true,
};
const publishes = (changes = [{ field: 'media.posterPath', revisionId: 'change-1', seq: 7 }]) =>
  jest.mocked(moderationApi.publish).mockResolvedValue({ changes } as never);
const refusesUpload = (problem?: string) =>
  jest
    .mocked(moderationApi.uploadImage)
    .mockRejectedValueOnce(new ApiError('VALIDATION_FAILED', 422, 'Refused', { problem }));

describe('an own picture of a title', () => {
  const onClose = jest.fn();
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const dialog = () => screen.getByRole('dialog', { name: /^(Постер|Фон|Якою)/ });
  const publishButton = () => screen.getByRole('button', { name: 'Опублікувати' });
  const isDesktop = (value: boolean) =>
    jest.mocked(useMediaQuery).mockImplementation((q) => value && q === DESKTOP_MEDIA_QUERY);

  const open = async (name: 'Постер' | 'Фон') => {
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
          })
        }
      >
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <FixTitleDialog
            media={{ mediaItemId: 'movie', type: 'movie' }}
            isOpen
            onClose={onClose}
            onFixMore={jest.fn()}
          />
        </I18nProvider>
        <ToastProvider />
      </QueryClientProvider>,
    );
    const row = new RegExp(`^${name}`);
    await waitFor(() => expect(screen.getByRole('button', { name: row })).toBeEnabled());
    press(row);
    await screen.findByRole('dialog', { name });
  };
  const pictureIs = (width: number, height: number) => {
    jest.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(width);
    jest.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(height);
  };
  const jpeg = (type = 'image/jpeg') => new File(['picture'], 'poster.jpg', { type });
  const choose = (file = jpeg()) => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('There is nothing to choose a file with');
    fireEvent.change(input, { target: { files: [file] } });
  };
  const chooseLanguage = async (name: string) => {
    press(/^Якою мовою напис\?/);
    fireEvent.click(await screen.findByRole('button', { name }));
    await waitFor(() => expect(screen.queryByRole('searchbox')).not.toBeInTheDocument());
  };
  const openReadyPoster = async () => {
    await open('Постер');
    await screen.findByRole('button', { name: /^Завантажити свій/ });
    choose();
    await screen.findByText('Розмір підходить, краї трохи обрізали');
  };

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    let files = 0;
    Object.assign(URL, {
      createObjectURL: jest.fn(() => `blob:file-${(files += 1)}`),
      revokeObjectURL: jest.fn(),
    });
    Object.assign(HTMLImageElement.prototype, { decode: jest.fn().mockResolvedValue(undefined) });
    pictureIs(1400, 2000);
    isDesktop(false);
    jest.mocked(useAuth).mockReturnValue({
      user: { id: 'nadia' },
      isAuthenticated: true,
      canModerate: true,
      refreshUser: jest.fn(),
    } as never);
    jest.mocked(moderationApi.uploadImage).mockResolvedValue(uploaded);
    siteHasPoster('/old.jpg');
    found();
    publishes();
  });

  afterEach(() => {
    act(() => {
      forgetPublishedValues();
      toast.clear();
    });
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('is uploaded and published only after its language is named', async () => {
    await openReadyPoster();
    expect(publishButton()).toBeDisabled();
    await chooseLanguage('Німецька');
    expect(moderationApi.uploadImage).not.toHaveBeenCalled();
    fireEvent.click(publishButton());

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(jest.mocked(moderationApi.uploadImage).mock.calls[0]?.[0]).toMatchObject({
      mediaItemId: 'movie',
      kind: 'poster',
    });
    expect(moderationApi.publish).toHaveBeenCalledWith(
      expect.objectContaining({
        changes: [{ field: 'media.posterPath', seen: '/old.jpg', value: OWN_PATH, language: 'de' }],
      }),
    );
  });

  it('names the backdrops without words as well as the rest', async () => {
    siteHasPoster('/old.jpg');
    found({ tmdb: [image('/b.jpg', 'zxx'), image('/plain.jpg', 'zxx'), image('/uk.jpg', 'uk')] });
    await open('Фон');

    const current = (await screen.findByText('Зараз на сайті')).parentElement;
    expect(current).toHaveTextContent('Без тексту');
    expect(screen.getByRole('button', { name: /^Фон \d+, Без тексту/ })).toHaveTextContent(
      'Без тексту',
    );
  });

  it('is a backdrop without a question about its language', async () => {
    pictureIs(1920, 1080);
    await open('Фон');
    await screen.findByRole('button', { name: /^Завантажити свій/ });
    choose();
    await screen.findByText('Розмір підходить, 1920 × 1080');
    expect(screen.queryByText('Якою мовою напис?')).not.toBeInTheDocument();
    fireEvent.click(publishButton());

    await waitFor(() => expect(moderationApi.publish).toHaveBeenCalled());
    expect(jest.mocked(moderationApi.publish).mock.calls[0]?.[0].changes[0]).toMatchObject({
      field: 'media.backdropPath',
      language: 'zxx',
    });
  });

  it.each([
    ['image/heic', 'Потрібен JPG, PNG або WebP. Збережіть картинку в одному з цих форматів.'],
    ['application/pdf', 'Потрібен JPG, PNG або WebP. Збережіть картинку в одному з цих форматів.'],
  ])('is refused at once when it is %s, and another one can be chosen', async (type, text) => {
    await open('Постер');
    await screen.findByRole('button', { name: /^Завантажити свій/ });
    choose(jpeg(type));

    expect(await screen.findByText(text)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Опублікувати' })).not.toBeInTheDocument();
    choose();
    expect(await screen.findByText('Розмір підходить, краї трохи обрізали')).toBeInTheDocument();
  });

  it('is refused when the browser cannot open it', async () => {
    await open('Постер');
    await screen.findByRole('button', { name: /^Завантажити свій/ });
    jest.mocked(HTMLImageElement.prototype.decode).mockRejectedValueOnce(new Error('broken'));
    choose();

    expect(await screen.findByText(/^Він не відкривається/)).toBeInTheDocument();
  });

  it.each([
    [400, 600, 'Картинка замала'],
    [1080, 1080, 'Це не схоже на постер'],
  ])('of %d × %d is shown with the reason it does not fit', async (width, height, title) => {
    pictureIs(width, height);
    await open('Постер');
    await screen.findByRole('button', { name: /^Завантажити свій/ });
    choose();

    expect(await screen.findByRole('alert')).toHaveTextContent(title);
    expect(screen.getByRole('button', { name: 'Вибрати іншу' })).toBeEnabled();
    expect(moderationApi.uploadImage).not.toHaveBeenCalled();
  });

  it('shows what the server refused after the browser had let it through', async () => {
    await openReadyPoster();
    await chooseLanguage('Українська');
    refusesUpload('not_image');
    fireEvent.click(publishButton());

    expect(await screen.findByText(/^Він не відкривається/)).toBeInTheDocument();
    expect(moderationApi.publish).not.toHaveBeenCalled();
  });

  it('shows how much is sent and can be cancelled', async () => {
    let options: UploadOptions = {};
    jest.mocked(moderationApi.uploadImage).mockImplementation((_, sent) => {
      options = sent;
      return new Promise((_resolve, reject) => {
        sent.signal?.addEventListener('abort', () => reject(new DOMException('', 'AbortError')));
      });
    });
    await openReadyPoster();
    await chooseLanguage('Українська');
    fireEvent.click(publishButton());
    await screen.findByRole('progressbar', { name: 'Завантажуємо, 0%' });
    act(() => options.onProgress?.(0.649));
    expect(screen.getByRole('progressbar', { name: 'Завантажуємо, 64%' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Вибрати інший' })).not.toBeInTheDocument();
    press('Скасувати завантаження');

    await waitFor(() => expect(publishButton()).toBeEnabled());
    expect(screen.queryByRole('progressbar')).not.toBeInTheDocument();
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(moderationApi.publish).not.toHaveBeenCalled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('is sent again only when it had not reached the server', async () => {
    await openReadyPoster();
    await chooseLanguage('Українська');
    jest.mocked(moderationApi.uploadImage).mockRejectedValueOnce(new TypeError('offline'));
    fireEvent.click(publishButton());
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Постер не завантажився. Спробуйте ще раз.',
    );

    jest.mocked(moderationApi.publish).mockRejectedValueOnce(new TypeError('offline'));
    fireEvent.click(publishButton());
    await waitFor(() => expect(moderationApi.publish).toHaveBeenCalledTimes(1));
    expect(await screen.findByRole('alert')).not.toHaveTextContent('не завантажився');
    fireEvent.click(publishButton());

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(moderationApi.uploadImage).toHaveBeenCalledTimes(2);
    const [first, second] = jest.mocked(moderationApi.publish).mock.calls;
    expect(second?.[0].clientKey).toBe(first?.[0].clientKey);
  });

  it('forgets a refusal of the language once another one is chosen', async () => {
    await openReadyPoster();
    await chooseLanguage('Українська');
    jest.mocked(moderationApi.publish).mockRejectedValueOnce(
      new ApiError('INVALID_FIX_VALUE', 422, 'Refused', {
        field: 'media.posterPath',
        problem: 'language_blocked',
      }),
    );
    fireEvent.click(publishButton());
    expect(await screen.findByRole('alert')).toHaveTextContent('російською');
    expect(publishButton()).toBeDisabled();
    await chooseLanguage('Англійська');

    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    expect(publishButton()).toBeEnabled();
  });

  it('is published over what somebody else has put there meanwhile', async () => {
    await openReadyPoster();
    await chooseLanguage('Українська');
    jest
      .mocked(moderationApi.publish)
      .mockRejectedValueOnce(new ApiError('VALUE_CHANGED', 409, 'Refused'));
    siteHasPoster('/other.jpg');
    fireEvent.click(publishButton());
    expect(await screen.findByText('Постер уже інший')).toBeInTheDocument();
    fireEvent.click(within(dialog()).getByRole('button', { name: /^Опублікувати/ }));

    await waitFor(() => expect(moderationApi.publish).toHaveBeenCalledTimes(2));
    expect(jest.mocked(moderationApi.publish).mock.calls[1]?.[0].changes).toEqual([
      { field: 'media.posterPath', seen: '/other.jpg', value: OWN_PATH, language: 'uk' },
    ]);
    expect(moderationApi.uploadImage).toHaveBeenCalledTimes(1);
  });

  it('already on the site opens to change only its language', async () => {
    siteHasPoster(OWN_PATH);
    found({ own: [image(OWN_PATH, 'uk'), image(OTHER_OWN_PATH, 'en')] });
    publishes([]);
    await open('Постер');
    fireEvent.click(
      await screen.findByRole('button', { name: 'Зараз на сайті. Свій постер, Українська' }),
    );
    expect(await screen.findByText('Свій постер')).toBeInTheDocument();
    expect(publishButton()).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Вибрати інший' })).not.toBeInTheDocument();
    await chooseLanguage('Німецька');
    fireEvent.click(publishButton());

    expect(await screen.findByText('Мову постера змінено')).toBeInTheDocument();
    expect(jest.mocked(moderationApi.publish).mock.calls[0]?.[0].changes).toEqual([
      { field: 'media.posterPath', seen: OWN_PATH, value: OWN_PATH, language: 'de' },
    ]);
    expect(moderationApi.uploadImage).not.toHaveBeenCalled();
  });

  it('stands first and has a filter of its own', async () => {
    found({ own: [image(OTHER_OWN_PATH, 'en')] });
    await open('Постер');
    expect(
      await screen.findByRole('button', { name: 'Постер 1, Свій, Англійська, 2000 × 3000' }),
    ).toBeInTheDocument();
    press(/^Свої/);

    await waitFor(() =>
      expect(screen.queryByRole('button', { name: /Українська/ })).not.toBeInTheDocument(),
    );
    expect(screen.getByRole('button', { name: /^Постер 1, Свій/ })).toBeInTheDocument();
  });

  it('can be added even when TMDB does not answer', async () => {
    siteHasPoster('/old.jpg');
    found({ tmdb: [], hasTmdbFailed: true });
    await open('Постер');

    expect(await screen.findByText('Не вдалося завантажити постери з TMDB')).toBeInTheDocument();
    choose();
    expect(await screen.findByText('Розмір підходить, краї трохи обрізали')).toBeInTheDocument();
  });

  it('is not offered where the server keeps no pictures', async () => {
    isDesktop(true);
    found({ canUpload: false });
    await open('Постер');
    await screen.findByRole('button', { name: /^Постер 1/ });

    expect(screen.queryByRole('button', { name: /^Завантажити свій/ })).not.toBeInTheDocument();
    fireEvent.paste(document.body, { clipboardData: { files: [jpeg()] } });
    expect(screen.queryByText('Свій постер')).not.toBeInTheDocument();
  });

  it('can be pasted or dropped anywhere on a computer', async () => {
    isDesktop(true);
    await open('Постер');
    await screen.findByRole('button', { name: /^Завантажити свій/ });
    fireEvent.paste(document.body, { clipboardData: { files: [] } });
    expect(await screen.findByText('У буфері немає картинки')).toBeInTheDocument();

    const files = { dataTransfer: { types: ['Files'], files: [jpeg()] } };
    fireEvent.dragOver(document.body, files);
    expect(screen.getByText('Відпустіть, щоб додати')).toBeInTheDocument();
    expect(await screen.findByText('Завантажити свій')).toBeInTheDocument();
    fireEvent.dragOver(document.body, files);
    const drop = createEvent.drop(document.body, files);
    fireEvent(document.body, drop);
    expect(drop.defaultPrevented).toBe(true);
    expect(await screen.findByText('Розмір підходить, краї трохи обрізали')).toBeInTheDocument();

    pictureIs(500, 750);
    fireEvent.paste(document.body, { clipboardData: { files: [jpeg('image/png')] } });
    expect(await screen.findByText('Розмір підходить, 500 × 750')).toBeInTheDocument();
    expect(URL.revokeObjectURL).toHaveBeenCalledWith('blob:file-1');
  });

  it('ignores a file dropped in the middle of an upload instead of leaving the site', async () => {
    isDesktop(true);
    jest.mocked(moderationApi.uploadImage).mockReturnValue(new Promise(() => {}));
    pictureIs(1920, 1080);
    await open('Фон');
    await screen.findByRole('button', { name: /^Завантажити свій/ });
    choose();
    await screen.findByText('Розмір підходить, 1920 × 1080');
    fireEvent.click(publishButton());
    await screen.findByRole('progressbar');
    const drop = createEvent.drop(document.body, {
      dataTransfer: { types: ['Files'], files: [jpeg('image/png')] },
    });
    fireEvent(document.body, drop);

    expect(drop.defaultPrevented).toBe(true);
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});

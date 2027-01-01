import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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
} from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { StillAsBackdrop } from '../fix-stills/still-as-backdrop';
import { FixTitleDialog } from '../fix-title-dialog';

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
    uploadImage: jest.fn(),
    publish: jest.fn(),
  },
}));

const OWN_PATH = `/own/b${'a'.repeat(32)}.jpg`;

const urls = (path: string): ImageUrls => ({
  thumb: path,
  small: path,
  medium: path,
  large: path,
  original: path,
});
const image = (path: string): TitleImage => ({
  path,
  image: urls(path),
  language: null,
  width: 3840,
  height: 2160,
});
const onSite = (field: PictureFixField, path: string | null): FixablePicture => ({
  field,
  path,
  image: path === null ? null : urls(path),
  isOurs: false,
  changedBy: null,
});
const contextWith = (shared: string | null, phone: string | null) => ({
  anchor: null,
  texts: [],
  pictures: [
    onSite('media.posterPath', '/poster.jpg'),
    onSite('media.backdropPath', shared),
    onSite('media.mobileBackdropPath', phone),
  ],
  trailerCount: 0,
  facts: [],
  usCertification: null,
});
const siteHas = (shared: string | null, phone: string | null = null) =>
  jest.mocked(moderationApi.getFixContext).mockResolvedValue(contextWith(shared, phone));

describe('the backdrops of a title', () => {
  const onClose = jest.fn();
  const press = (name: string | RegExp, place = within(document.body)) =>
    fireEvent.click(place.getByRole('button', { name }));
  const slot = (name: 'На телефоні' | 'На компʼютері') =>
    within(screen.getByRole('region', { name }));
  const publishButton = () => screen.getByRole('button', { name: 'Опублікувати' });
  const sent = () => jest.mocked(moderationApi.publish).mock.calls.at(-1)?.[0].changes;

  const show = (dialog: ReactNode) =>
    render(
      <QueryClientProvider
        client={
          new QueryClient({
            defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
          })
        }
      >
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          {dialog}
        </I18nProvider>
        <ToastProvider />
      </QueryClientProvider>,
    );
  const open = async () => {
    show(
      <FixTitleDialog
        media={{ mediaItemId: 'movie', type: 'movie', title: 'Матриця' }}
        isOpen
        onClose={onClose}
        onFixMore={jest.fn()}
      />,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /^Фон/ })).toBeEnabled());
    press(/^Фон/);
    await screen.findByRole('dialog', { name: 'Фон' });
    await screen.findByRole('button', { name: /^Фон 1/ });
  };
  const openPreview = async () => {
    await open();
    press(/^Фон 1/);
    await screen.findByRole('region', { name: 'На телефоні' });
  };
  const choose = () => {
    const input = document.querySelector<HTMLInputElement>('input[type="file"]');
    if (!input) throw new Error('There is nothing to choose a file with');
    const file = new File(['picture'], 'wide.jpg', { type: 'image/jpeg' });
    fireEvent.change(input, { target: { files: [file] } });
  };
  const loses = (shared: string, phone: string | null = null) => {
    jest
      .mocked(moderationApi.publish)
      .mockRejectedValueOnce(new ApiError('VALUE_CHANGED', 409, 'Changed'));
    siteHas(shared, phone);
  };

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    Object.assign(URL, { createObjectURL: () => 'blob:file', revokeObjectURL: jest.fn() });
    Object.assign(HTMLImageElement.prototype, { decode: jest.fn().mockResolvedValue(undefined) });
    jest.spyOn(HTMLImageElement.prototype, 'naturalWidth', 'get').mockReturnValue(1920);
    jest.spyOn(HTMLImageElement.prototype, 'naturalHeight', 'get').mockReturnValue(1080);
    jest.mocked(useAuth).mockReturnValue({
      user: { id: 'nadia' },
      isAuthenticated: true,
      canModerate: true,
      refreshUser: jest.fn(),
    } as never);
    jest.mocked(moderationApi.getTitleImages).mockResolvedValue({
      current: '/old.jpg',
      currentMobile: null,
      own: [],
      tmdb: [image('/one.jpg'), image('/two.jpg')],
      hasTmdbFailed: false,
      canUpload: true,
      originalLanguage: 'en',
      blockedLanguages: ['ru'],
    });
    jest
      .mocked(moderationApi.uploadImage)
      .mockResolvedValue({ ...image(OWN_PATH), wasCropped: false });
    jest.mocked(moderationApi.publish).mockResolvedValue({
      changes: [{ field: 'media.backdropPath', revisionId: 'change-1', seq: 7 }],
    });
    siteHas('/old.jpg');
  });

  afterEach(() => {
    act(() => {
      forgetPublishedValues();
      toast.clear();
    });
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('change on both screens with one pick', async () => {
    await openPreview();
    expect(slot('На телефоні').getByText('Новий')).toBeInTheDocument();
    expect(slot('На компʼютері').getByText('Новий')).toBeInTheDocument();
    fireEvent.click(publishButton());

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent()).toEqual([
      { field: 'media.backdropPath', seen: '/old.jpg', value: '/one.jpg', language: undefined },
    ]);
  });

  it('can stay as now on a phone, and the new one can be put back', async () => {
    await openPreview();
    press('Лишити як зараз', slot('На телефоні'));
    expect(slot('На телефоні').getByText('Як зараз')).toBeInTheDocument();
    press('Лишити як зараз', slot('На компʼютері'));
    expect(publishButton()).toBeDisabled();
    press('Поставити новий', slot('На компʼютері'));
    fireEvent.click(publishButton());

    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sent()).toMatchObject([
      { field: 'media.backdropPath', value: '/one.jpg' },
      { field: 'media.mobileBackdropPath', seen: null, value: '/old.jpg' },
    ]);
  });

  it('get another picture for a phone from a list of its own', async () => {
    await openPreview();
    press('Вибрати інший', slot('На телефоні'));
    expect(await screen.findByRole('dialog', { name: 'Фон на телефоні' })).toBeInTheDocument();
    press(/^Фон 2/);
    await screen.findByRole('dialog', { name: 'Фон' });
    fireEvent.click(publishButton());

    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sent()).toMatchObject([
      { field: 'media.backdropPath', value: '/one.jpg' },
      { field: 'media.mobileBackdropPath', value: '/two.jpg' },
    ]);
  });

  it('become one again when the picture of the computer is picked for both', async () => {
    siteHas('/old.jpg', '/phone.jpg');
    await open();
    press('Фон. На компʼютері');
    expect(await screen.findByRole('region', { name: 'На телефоні' })).toHaveTextContent('Новий');
    expect(slot('На компʼютері').getByText('Як зараз')).toBeInTheDocument();
    fireEvent.click(publishButton());

    await waitFor(() => expect(sent()).toBeDefined());
    expect(sent()).toMatchObject([
      { field: 'media.mobileBackdropPath', seen: '/phone.jpg', value: null },
    ]);
  });

  it('take a file, which is sent at once and then shown on both screens', async () => {
    await open();
    choose();
    await screen.findByRole('region', { name: 'На телефоні' });
    expect(moderationApi.uploadImage).toHaveBeenCalledWith(
      expect.objectContaining({ mediaItemId: 'movie', kind: 'backdrop' }),
      expect.anything(),
    );
    fireEvent.click(publishButton());

    await waitFor(() => expect(sent()).toBeDefined());
    expect(sent()).toMatchObject([
      { field: 'media.backdropPath', value: OWN_PATH, language: 'zxx' },
    ]);
  });

  it('take a file for the phone alone', async () => {
    await openPreview();
    press('Вибрати інший', slot('На телефоні'));
    await screen.findByRole('dialog', { name: 'Фон на телефоні' });
    choose();
    await screen.findByRole('dialog', { name: 'Фон' });
    fireEvent.click(publishButton());

    await waitFor(() => expect(sent()).toHaveLength(2));
    expect(sent()?.[0]).toMatchObject({ value: '/one.jpg' });
    expect(sent()?.[1]).toMatchObject({ value: OWN_PATH });
  });

  it('can drop a file on its way without leaving the list', async () => {
    jest.mocked(moderationApi.uploadImage).mockImplementation(
      (_, { signal }: UploadOptions = {}) =>
        new Promise((_resolve, reject) => {
          signal?.addEventListener('abort', () => reject(new Error('aborted')));
        }),
    );
    await open();
    choose();
    press(
      await screen
        .findByRole('button', { name: 'Скасувати завантаження' })
        .then(() => /^Скасувати/),
    );

    expect(await screen.findByRole('button', { name: /^Фон 1/ })).toBeInTheDocument();
    expect(screen.queryByRole('region', { name: 'На телефоні' })).not.toBeInTheDocument();
  });

  it('offer to send a file again after a failure', async () => {
    jest.mocked(moderationApi.uploadImage).mockRejectedValueOnce(new Error('offline'));
    await open();
    choose();
    expect(await screen.findByText(/^Фон не завантажився/)).toBeInTheDocument();
    press('Завантажити ще раз');

    expect(await screen.findByRole('region', { name: 'На телефоні' })).toBeInTheDocument();
    expect(moderationApi.uploadImage).toHaveBeenCalledTimes(2);
  });

  it('ask before covering what somebody else has put on a phone meanwhile', async () => {
    await openPreview();
    loses('/old.jpg', '/theirs.jpg');
    fireEvent.click(publishButton());
    expect(await screen.findByText('Фон на телефоні вже інший')).toBeInTheDocument();
    press('Лишити той, що на сайті');

    await waitFor(() => expect(moderationApi.publish).toHaveBeenCalledTimes(2));
    expect(sent()).toMatchObject([{ field: 'media.backdropPath', value: '/one.jpg' }]);
    await waitFor(() => expect(onClose).toHaveBeenCalled());
  });

  it('ask once when both have changed meanwhile', async () => {
    await openPreview();
    loses('/theirs.jpg');
    fireEvent.click(publishButton());
    expect(await screen.findByText('Обидва фони вже інші')).toBeInTheDocument();
    press('Опублікувати мої');

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sent()).toMatchObject([
      { field: 'media.backdropPath', seen: '/theirs.jpg', value: '/one.jpg' },
    ]);
  });

  it('close quietly when somebody else has already put the same one', async () => {
    await openPreview();
    loses('/one.jpg');
    fireEvent.click(publishButton());

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(moderationApi.publish).toHaveBeenCalledTimes(1);
  });

  it('say that the picture is gone and wait for another one', async () => {
    jest.mocked(moderationApi.publish).mockRejectedValueOnce(
      new ApiError('INVALID_FIX_VALUE', 400, 'Refused', {
        field: 'media.backdropPath',
        problem: 'image_unknown',
      }),
    );
    await openPreview();
    fireEvent.click(publishButton());

    expect(await screen.findByText(/^Цієї картинки на TMDB вже немає/)).toBeInTheDocument();
    expect(publishButton()).toBeDisabled();
  });

  it('ask about unsaved changes only after the picture they opened with was changed', async () => {
    show(
      <StillAsBackdrop
        place={{ mediaItemId: 'movie' }}
        path="/one.jpg"
        isOpen
        offerUndo={jest.fn()}
        onClose={onClose}
      />,
    );
    await screen.findByRole('region', { name: 'На телефоні' });
    press('Назад');
    expect(onClose).toHaveBeenCalledTimes(1);

    fireEvent.click(slot('На телефоні').getByRole('button', { name: 'Лишити як зараз' }));
    press('Назад');
    expect(await screen.findByText('Скинути зміни?')).toBeInTheDocument();
    expect(onClose).toHaveBeenCalledTimes(1);
  });
});

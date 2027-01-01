import type { ReactNode } from 'react';
import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { moderationApi, type RevisionDetails, type RevisionReason } from '@/shared/api';
import { forgetPublishedValues, usePublishedValue } from '@/entities/fix';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import {
  POSTER_CHANGE,
  UNKNOWN_FIELD,
  detailChange,
  revision,
  revisionDetails,
  revisionPicture,
  stillChange,
  trailerChange,
} from '../model/revision.fixture';
import { ChangeView } from './change-view';

jest.mock('next/navigation', () => ({
  usePathname: () => '/moderation',
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({ push: jest.fn(), back: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { getRevision: jest.fn(), revert: jest.fn() },
}));

function renderView(view: ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {view}
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.mocked(useAuth).mockReturnValue({
    isAdmin: false,
    canModerate: true,
    refreshUser: jest.fn().mockResolvedValue(undefined),
    user: { id: 'nadia' },
    isAuthenticated: true,
    isLoading: false,
  } as never);
});

afterEach(() => {
  onlineManager.setOnline(true);
  act(() => toast.clear());
  act(() => forgetPublishedValues());
  jest.resetAllMocks();
});

describe('ChangeView', () => {
  const openChange = async (changes: Partial<RevisionDetails> = {}) => {
    jest.mocked(moderationApi.getRevision).mockResolvedValue(revisionDetails(changes));
    renderView(<ChangeView revisionId="change-1" />);
    await screen.findByRole('heading', { name: 'Тихий берег' });
  };
  const later = revision({ id: 'change-2', textBefore: 'Пілот', textAfter: 'Перша серія' });

  it('shows the text before and after and where to see it', async () => {
    await openChange();

    expect(screen.getByText('Було, з джерела').parentElement).toHaveTextContent('Pilot');
    expect(screen.getByText('Стало').parentElement).toHaveTextContent('Пілот');
    expect(screen.getByRole('link', { name: 'Відкрити на сайті' })).toHaveAttribute(
      'href',
      '/shows/quiet-shore?season=1',
    );
  });

  it('asks to reload the page instead of showing a change that it does not know', async () => {
    await openChange({ ...UNKNOWN_FIELD, textBefore: '/own/a.jpg', textAfter: null });

    expect(screen.getByText(/оновіть сторінку/)).toBeInTheDocument();
    expect(screen.queryByText('/own/a.jpg')).not.toBeInTheDocument();
    expect(screen.queryByRole('heading', { name: 'Опис' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повернути як було' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Оновити' })).toBeInTheDocument();
  });

  it('leaves out a reason that it has no words for', async () => {
    const code = 'from_the_future' as RevisionReason['code'];
    await openChange({ reason: { code, note: null } });

    expect(screen.queryByText('Причина')).not.toBeInTheDocument();
    expect(screen.queryByText(/from_the_future/)).not.toBeInTheDocument();
  });

  it('returns the old text at once when nothing depends on it', async () => {
    await openChange();
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    press('Повернути як було');

    expect(await screen.findByText('Повернули, як було')).toBeInTheDocument();
    expect(moderationApi.revert).toHaveBeenCalledWith('change-1', { expectedHeadSeq: 1 });
    expect(screen.queryByRole('button', { name: 'Повернути як було' })).not.toBeInTheDocument();
  });

  it('shows newer changes before it removes them', async () => {
    await openChange({ headSeq: 2, laterChanges: [later] });
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    press('Повернути як було');

    const dialog = await screen.findByRole('dialog', { name: 'Після цієї зміни була ще одна' });
    expect(within(dialog).getByText('Перша серія')).toBeInTheDocument();
    expect(moderationApi.revert).not.toHaveBeenCalled();
    fireEvent.click(within(dialog).getByRole('button', { name: 'Повернути' }));

    await waitFor(() =>
      expect(moderationApi.revert).toHaveBeenCalledWith('change-1', { expectedHeadSeq: 2 }),
    );
    expect(await screen.findByText('Повернули, як було')).toBeInTheDocument();
  });

  it('counts several newer changes', async () => {
    await openChange({ headSeq: 3, laterChanges: [later, { ...later, id: 'change-3' }] });
    press('Повернути як було');

    expect(
      await screen.findByRole('dialog', { name: 'Після цієї зміни є новіші: 2' }),
    ).toBeInTheDocument();
  });

  it('asks for a reason before it returns the change of another person', async () => {
    await openChange({ needsReason: true });
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    press('Повернути як було');
    const dialog = await screen.findByRole('dialog', { name: 'Повернути стару назву?' });
    const confirm = within(dialog).getByRole('button', { name: 'Повернути' });

    fireEvent.click(confirm);
    expect(await within(dialog).findByText('Виберіть причину')).toBeInTheDocument();
    expect(within(dialog).getByRole('radio', { name: 'Є офіційний переклад' })).toHaveFocus();

    fireEvent.click(within(dialog).getByRole('radio', { name: 'Інша причина' }));
    fireEvent.click(confirm);
    const note = await within(dialog).findByRole('textbox', { name: 'Що не так' });
    expect(note).toHaveFocus();
    expect(moderationApi.revert).not.toHaveBeenCalled();

    fireEvent.change(note, { target: { value: '  Ідеться про інше  ' } });
    fireEvent.click(confirm);
    await waitFor(() =>
      expect(moderationApi.revert).toHaveBeenCalledWith('change-1', {
        expectedHeadSeq: 1,
        reason: { code: 'other', note: 'Ідеться про інше' },
      }),
    );
  });

  it('loads the change again when the text has moved on', async () => {
    await openChange();
    jest.mocked(moderationApi.revert).mockRejectedValue(new ApiError('HISTORY_CHANGED', 409, ''));
    press('Повернути як було');

    expect(await screen.findByText('Це щойно змінили. Перевірте ще раз.')).toBeInTheDocument();
    await waitFor(() => expect(moderationApi.getRevision).toHaveBeenCalledTimes(2));
    expect(screen.getByRole('button', { name: 'Повернути як було' })).toBeInTheDocument();
  });

  it.each([true, false])('keeps the button when returning failed, online: %s', async (isOnline) => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    await openChange();
    jest.mocked(moderationApi.revert).mockRejectedValue(new TypeError('Failed to fetch'));
    act(() => onlineManager.setOnline(isOnline));
    press('Повернути як було');

    expect(await screen.findByText('Не вдалося повернути. Спробуйте ще раз.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Повернути як було' })).toBeEnabled();
  });

  it('offers no way back for a change that was already returned', async () => {
    await openChange({ isReverted: true, canRevert: false });

    expect(screen.getByText('Цю зміну вже повернули')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повернути як було' })).not.toBeInTheDocument();
  });

  describe('of a picture', () => {
    const HERS = {
      ...POSTER_CHANGE,
      restoredPicture: POSTER_CHANGE.pictureBefore,
      allowedReasons: ['low_quality', 'other'],
    } satisfies Partial<RevisionDetails>;

    it('shows both posters and the language of the new one', async () => {
      await openChange(HERS);

      expect(screen.getByRole('heading', { name: 'Постер' })).toBeInTheDocument();
      expect(screen.getByText('Було, з джерела')).toBeInTheDocument();
      expect(screen.getByText('Українська')).toBeInTheDocument();
      expect(screen.queryByText(/який зараз на TMDB/)).not.toBeInTheDocument();
    });

    it.each([
      [revisionPicture('/other.jpg'), 'Повернемо постер, який зараз на TMDB.'],
      [null, 'На TMDB постера вже немає, тож він просто зникне.'],
    ])('warns when something else than the old poster returns', async (restoredPicture, note) => {
      await openChange({ ...HERS, restoredPicture });

      expect(screen.getByText(note)).toBeInTheDocument();
    });

    it('shows what returns and offers only the reasons that fit a picture', async () => {
      await openChange({ ...HERS, needsReason: true });
      press('Повернути як було');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Повернути старий постер?' }),
      );

      expect(dialog.getByText('Повернемо')).toBeInTheDocument();
      expect(dialog.getAllByRole('radio').map((radio) => radio.getAttribute('value'))).toEqual([
        'low_quality',
        'other',
      ]);
    });

    it('lists the newer posters that go away', async () => {
      const later = revision({
        ...POSTER_CHANGE,
        id: 'change-2',
        pictureAfter: revisionPicture('/newest.jpg', 'de'),
      });
      await openChange({ ...HERS, laterChanges: [later] });
      press('Повернути як було');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Після цієї зміни була ще одна' }),
      );

      expect(dialog.getByText(/повернути старий постер, новіші/)).toBeInTheDocument();
      expect(dialog.getByText('Німецька')).toBeInTheDocument();
    });
  });

  describe('of a trailer', () => {
    const OFFICIAL = { name: 'Офіційний', language: 'uk', isHidden: false };
    const RENAMED = { ...OFFICIAL, name: 'Другий трейлер', language: 'en' };
    const ADDED = {
      ...trailerChange('added', null, OFFICIAL),
      allowedReasons: ['copied_or_russian', 'other'],
    } satisfies Partial<RevisionDetails>;

    it('plays the added trailer in place', async () => {
      await openChange(ADDED);

      expect(screen.getByRole('heading', { name: 'Доданий трейлер' })).toBeInTheDocument();
      expect(screen.getByText('Українська')).toBeInTheDocument();
      press('Дивитись: Офіційний');
      expect(screen.getByTitle('Офіційний')).toHaveAttribute(
        'src',
        expect.stringContaining('uktrailer01'),
      );
    });

    it('shows the name and the language before and after', async () => {
      await openChange({
        ...trailerChange('edited', OFFICIAL, RENAMED),
        restoredTrailer: OFFICIAL,
      });

      expect(screen.getByText('Було').parentElement).toHaveTextContent('ОфіційнийУкраїнська');
      expect(screen.getByText('Стало').parentElement).toHaveTextContent('Другий трейлерАнглійська');
      expect(screen.queryByText(/на TMDB/)).not.toBeInTheDocument();
    });

    it.each([
      [{ ...OFFICIAL, name: 'Інша назва' }, 'Повернемо трейлер, який зараз на TMDB.'],
      [null, 'На TMDB цього трейлера вже немає, тож він просто зникне.'],
    ])('warns when something else than the old trailer returns', async (restoredTrailer, note) => {
      await openChange({ ...trailerChange('edited', OFFICIAL, RENAMED), restoredTrailer });

      expect(screen.getByText(note)).toBeInTheDocument();
    });

    it('asks why a trailer of another person is removed', async () => {
      jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
      await openChange({ ...ADDED, needsReason: true });
      press('Повернути як було');
      const dialog = within(await screen.findByRole('dialog', { name: 'Прибрати трейлер?' }));

      expect(dialog.getByText('Зникне зі сторінки')).toBeInTheDocument();
      expect(dialog.getByText('Чому прибираєте?')).toBeInTheDocument();
      fireEvent.click(dialog.getByRole('radio', { name: 'Російською мовою' }));
      fireEvent.click(dialog.getByRole('button', { name: 'Прибрати' }));

      await waitFor(() =>
        expect(moderationApi.revert).toHaveBeenCalledWith('change-1', {
          expectedHeadSeq: 1,
          reason: { code: 'copied_or_russian', note: null },
        }),
      );
    });

    it('lists the newer changes that go away', async () => {
      const newer = revision({ ...trailerChange('edited', OFFICIAL, RENAMED), id: 'change-2' });
      await openChange({ ...ADDED, laterChanges: [newer] });
      press('Повернути як було');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Після цієї зміни була ще одна' }),
      );

      expect(dialog.getByText(/повернути трейлер, новіші/)).toBeInTheDocument();
      expect(dialog.getByText('Другий трейлер')).toBeInTheDocument();
      expect(dialog.getByText('Додано трейлер: Офіційний')).toBeInTheDocument();
      expect(dialog.getByText('Змінено трейлер: Другий трейлер')).toBeInTheDocument();
    });

    it('explains that the page has no place for a returned trailer', async () => {
      jest
        .mocked(moderationApi.revert)
        .mockRejectedValue(
          new ApiError('CANNOT_REVERT', 409, 'Full', { problem: 'trailer_limit' }),
        );
      await openChange({
        ...trailerChange('hidden', OFFICIAL, { ...OFFICIAL, isHidden: true }),
        restoredTrailer: OFFICIAL,
      });
      press('Повернути як було');

      expect(await screen.findByText(/На сторінці вже шість трейлерів/)).toBeInTheDocument();
    });
  });

  describe('of a detail', () => {
    const PREMIERE = detailChange('media.theatricalReleaseDate', null, '2024-02-29');

    it('shows both values in words', async () => {
      await openChange(PREMIERE);

      expect(screen.getByRole('heading', { name: 'У кіно' })).toBeInTheDocument();
      expect(screen.getByText('Було').parentElement).toHaveTextContent('Не вказано');
      expect(screen.getByText('Стало').parentElement).toHaveTextContent('29 лютого 2024');
    });

    it('shows what returns and what goes away', async () => {
      const newer = revision({
        ...detailChange('media.theatricalReleaseDate', '2024-02-29', '2024-03-01'),
        id: 'change-2',
      });
      await openChange({ ...PREMIERE, laterChanges: [newer] });
      press('Повернути як було');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Після цієї зміни була ще одна' }),
      );

      expect(dialog.getByText(/повернути, як було, новіші/)).toBeInTheDocument();
      expect(dialog.getByText('Повернемо').parentElement).toHaveTextContent('Не вказано');
      expect(dialog.getByText('1 березня 2024 р.')).toBeInTheDocument();
    });

    it('offers reasons about data, not about a translation', async () => {
      await openChange({ ...PREMIERE, needsReason: true, allowedReasons: ['inaccurate', 'other'] });
      press('Повернути як було');
      const dialog = within(await screen.findByRole('dialog', { name: 'Повернути, як було?' }));

      expect(dialog.getByRole('radio', { name: 'Неправильні дані' })).toBeInTheDocument();
    });
  });

  describe('of the backdrop on phones', () => {
    it('names the shared backdrop where there was no separate one', async () => {
      await openChange({
        ...POSTER_CHANGE,
        field: 'media.mobileBackdropPath',
        pictureBefore: null,
        needsReason: true,
      });

      expect(screen.getByRole('heading', { name: 'Фон на телефоні' })).toBeInTheDocument();
      expect(screen.getByText('Було').parentElement).toHaveTextContent('Спільний фон');
      expect(screen.queryByText(/на TMDB/)).not.toBeInTheDocument();
      press('Повернути як було');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Повернути старий фон на телефоні?' }),
      );
      expect(dialog.getByText('Повернемо').parentElement).toHaveTextContent('Спільний фон');
    });
  });

  describe('of a still', () => {
    function PageStill() {
      const place = { mediaItemId: 'show', stillPath: '/still.jpg' };
      return <output>{usePublishedValue(place, 'media.stills', 'hidden') ?? 'shown'}</output>;
    }

    it('returns a hidden still to the page at once', async () => {
      jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
      jest
        .mocked(moderationApi.getRevision)
        .mockResolvedValue(revisionDetails(stillChange('hidden')));
      renderView(
        <>
          <ChangeView revisionId="change-1" />
          <PageStill />
        </>,
      );

      expect(await screen.findByRole('heading', { name: 'Схований кадр' })).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('hidden');
      press('Повернути як було');
      expect(await screen.findByText('Повернули, як було')).toBeInTheDocument();
      expect(screen.getByRole('status')).toHaveTextContent('shown');
    });

    it('asks why a still that another person returned is hidden again', async () => {
      await openChange({ ...stillChange('returned'), needsReason: true });

      expect(screen.getByRole('heading', { name: 'Повернутий кадр' })).toBeInTheDocument();
      press('Повернути як було');
      const dialog = within(await screen.findByRole('dialog', { name: 'Сховати кадр?' }));
      expect(dialog.getByText('Зникне зі сторінки')).toBeInTheDocument();
      expect(dialog.getByText('Чому ховаєте?')).toBeInTheDocument();
      expect(dialog.getByRole('button', { name: 'Сховати' })).toBeInTheDocument();
    });

    it('lists the newer changes of the same still', async () => {
      const newer = revision({ ...stillChange('returned'), id: 'change-2' });
      await openChange({ ...stillChange('hidden'), laterChanges: [newer] });
      press('Повернути як було');
      const dialog = within(
        await screen.findByRole('dialog', { name: 'Після цієї зміни була ще одна' }),
      );

      expect(dialog.getByText('Сховано кадр')).toBeInTheDocument();
      expect(dialog.getByText('Повернуто кадр')).toBeInTheDocument();
    });
  });

  it('keeps the skeleton when loading fails during the slide', async () => {
    document.documentElement.setAttribute('data-nav-transition', 'nav-forward');
    jest.mocked(moderationApi.getRevision).mockRejectedValue(new TypeError('Failed to fetch'));
    renderView(<ChangeView revisionId="change-1" />);
    await waitFor(() => expect(moderationApi.getRevision).toHaveBeenCalled());
    await act(async () => {});
    expect(screen.queryByRole('button', { name: 'Спробувати ще раз' })).not.toBeInTheDocument();

    document.documentElement.removeAttribute('data-nav-transition');
    expect(await screen.findByRole('button', { name: 'Спробувати ще раз' })).toBeInTheDocument();
  });

  it('says that there is no such change', async () => {
    jest
      .mocked(moderationApi.getRevision)
      .mockRejectedValue(new ApiError('RESOURCE_NOT_FOUND', 404, 'Not found'));
    renderView(<ChangeView revisionId="unknown" />);

    expect(await screen.findByText('Такої зміни немає')).toBeInTheDocument();
  });
});

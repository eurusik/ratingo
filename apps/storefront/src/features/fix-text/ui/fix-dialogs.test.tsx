import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider, onlineManager } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { beginModeratorGuide, completeFirstFix } from '@/entities/team-role';
import { moderationApi, type FixContext, type FixableText } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { forgetPublishedTexts, usePublishedText } from '../model/published-texts';
import { FixEpisodeDialog } from './fix-episode-dialog';
import { FixTitleDialog } from './fix-title-dialog';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { getFixContext: jest.fn(), publish: jest.fn(), revert: jest.fn() },
}));

const ANCHOR = { originalTitle: 'Pilot', titleIsUnique: true, airDay: '2026-01-04', seasonSize: 8 };
const LIBRARY_LIST = ['library', 'lists', 'watching'];
const MOVIE = { mediaItemId: 'movie', title: 'Матриця' };

const text = (field: FixableText['field'], changes: Partial<FixableText> = {}): FixableText => ({
  field,
  text: 'Текст джерела',
  sourceText: 'Текст джерела',
  isOurs: false,
  canClear: false,
  maxLength: 150,
  changedBy: null,
  ...changes,
});
const ours = (field: FixableText['field'], value: string, author: string | null = 'oksana') =>
  text(field, {
    text: value,
    isOurs: true,
    canClear: true,
    changedBy: { username: author, changedAt: '2026-12-28T10:00:00.000Z' },
  });

const siteHas = (...texts: FixableText[]) => {
  const context: FixContext = {
    anchor: texts.some(({ field }) => field.startsWith('episode')) ? ANCHOR : null,
    texts,
  };
  jest.mocked(moderationApi.getFixContext).mockResolvedValueOnce(context);
};
const apiAnswers = (code: string, details?: unknown) =>
  jest
    .mocked(moderationApi.publish)
    .mockRejectedValueOnce(new ApiError(code, 409, 'Refused', details));
const saved = (...fields: FixableText['field'][]) => ({
  changes: fields.map((field, index) => ({ field, revisionId: `change-${index + 1}`, seq: 7 })),
});
const sentRequest = (call: number) => jest.mocked(moderationApi.publish).mock.calls[call]?.[0];

function ShownOverview() {
  return <p>На сторінці: {usePublishedText(MOVIE, 'media.overview', 'Текст джерела')}</p>;
}

const PUBLISHING_FAILED = 'Не вдалося опублікувати. Спробуйте ще раз.';

const refreshUser = jest.fn();
const signedInAs = (canModerate: boolean) =>
  jest.mocked(useAuth).mockReturnValue({
    user: { id: 'oksana' },
    isAuthenticated: true,
    canModerate,
    refreshUser,
  } as never);

beforeEach(() => signedInAs(true));

function renderWithProviders(dialog: React.ReactNode) {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  queryClient.setQueryData(LIBRARY_LIST, ['Матриця']);
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        {dialog}
        <ShownOverview />
        <ToastProvider />
      </I18nProvider>
    </QueryClientProvider>,
  );
  return queryClient;
}

const typeInto = (label: string, value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });
const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

describe('fixing the texts of a title', () => {
  const onClose = jest.fn();

  const openOverview = async () => {
    const queryClient = renderWithProviders(
      <FixTitleDialog media={MOVIE} isOpen onClose={onClose} />,
    );
    const row = await screen.findByRole('button', { name: /^Опис/ });
    await waitFor(() => expect(row).toBeEnabled());
    fireEvent.click(row);
    await screen.findByRole('textbox', { name: 'Опис' });
    return queryClient;
  };

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
  });

  afterEach(() => {
    onlineManager.setOnline(true);
    act(() => {
      forgetPublishedTexts();
      toast.clear();
    });
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('publishes the new text, shows it on the page and closes', async () => {
    siteHas(text('media.title'), text('media.overview'));
    jest.mocked(moderationApi.publish).mockResolvedValue(saved('media.overview'));
    await openOverview();
    expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeDisabled();

    typeInto('Опис', '  Наш опис  ');
    press('Опублікувати');

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sentRequest(0)).toEqual({
      clientKey: expect.any(String),
      mediaItemId: 'movie',
      changes: [{ field: 'media.overview', seen: 'Текст джерела', value: 'Наш опис' }],
    });
    expect(screen.getByText('На сторінці: Наш опис')).toBeInTheDocument();
    expect(await screen.findByText('Уже на сайті')).toBeInTheDocument();
  });

  it('offers only the texts that it can edit when the site sends more', async () => {
    siteHas(
      text('media.fromTheFuture' as FixableText['field'], { text: '/own/a.jpg' }),
      text('media.title'),
      text('media.overview'),
    );
    renderWithProviders(<FixTitleDialog media={MOVIE} isOpen onClose={onClose} />);

    await waitFor(() => expect(screen.getByRole('button', { name: /^Опис/ })).toBeEnabled());
    expect(within(screen.getByRole('dialog')).getAllByRole('listitem')).toHaveLength(2);
    expect(screen.queryByText('/own/a.jpg')).not.toBeInTheDocument();
  });

  it('celebrates the very first fix of a new moderator once', async () => {
    beginModeratorGuide('oksana');
    siteHas(text('media.title'), text('media.overview'));
    jest.mocked(moderationApi.publish).mockResolvedValue(saved('media.overview'));
    await openOverview();

    typeInto('Опис', 'Наш опис');
    press('Опублікувати');

    expect(await screen.findByText('Перша правка на сайті')).toBeInTheDocument();
    expect(completeFirstFix('oksana')).toBe(false);
  });

  it('makes the lists that show the title load it again', async () => {
    siteHas(text('media.title'), text('media.overview'));
    jest.mocked(moderationApi.publish).mockResolvedValue(saved('media.overview'));
    const queryClient = await openOverview();
    typeInto('Опис', 'Наш опис');
    press('Опублікувати');

    await waitFor(() => expect(queryClient.getQueryState(LIBRARY_LIST)?.isInvalidated).toBe(true));
    expect(moderationApi.getFixContext).toHaveBeenCalledTimes(1);
  });

  it('takes the published text back from the notice', async () => {
    siteHas(text('media.title'), text('media.overview'));
    jest.mocked(moderationApi.publish).mockResolvedValue(saved('media.overview'));
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    await openOverview();
    typeInto('Опис', 'Наш опис');
    press('Опублікувати');

    fireEvent.click(await screen.findByRole('button', { name: 'Повернути як було' }));

    await waitFor(() =>
      expect(moderationApi.revert).toHaveBeenCalledWith('change-1', { expectedHeadSeq: 7 }),
    );
    expect(await screen.findByText('На сторінці: Текст джерела')).toBeInTheDocument();
  });

  it('keeps the draft and sends the same request again after a failure', async () => {
    siteHas(text('media.title'), text('media.overview'));
    jest.mocked(moderationApi.publish).mockRejectedValueOnce(new TypeError('Failed to fetch'));
    jest.mocked(moderationApi.publish).mockResolvedValueOnce(saved('media.overview'));
    await openOverview();
    typeInto('Опис', 'Наш опис');
    press('Опублікувати');

    expect(await screen.findByText(PUBLISHING_FAILED)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Опис' })).toHaveValue('Наш опис');
    press('Опублікувати');

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sentRequest(1)).toEqual(sentRequest(0));
  });

  it('says at once that nothing was published without a connection', async () => {
    siteHas(text('media.title'), text('media.overview'));
    jest.mocked(moderationApi.publish).mockRejectedValue(new TypeError('Failed to fetch'));
    await openOverview();
    typeInto('Опис', 'Наш опис');
    act(() => onlineManager.setOnline(false));
    press('Опублікувати');

    expect(await screen.findByText(PUBLISHING_FAILED)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Опис' })).toHaveValue('Наш опис');
  });

  it('keeps the draft but stops publishing after the person lost the role', async () => {
    siteHas(text('media.title'), text('media.overview'));
    apiAnswers('MODERATION_ACCESS_REQUIRED');
    refreshUser.mockImplementation(async () => signedInAs(false));
    await openOverview();
    typeInto('Опис', 'Наш опис');
    press('Опублікувати');

    expect(await screen.findByText('Ви більше не модератор')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Опис' })).toHaveValue('Наш опис');
    expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeDisabled();
    expect(onClose).not.toHaveBeenCalled();
  });

  it('shows what is wrong with the text next to the field', async () => {
    siteHas(text('media.title'), text('media.overview'));
    apiAnswers('INVALID_FIX_VALUE', { field: 'media.overview', problem: 'has_contacts' });
    await openOverview();
    typeInto('Опис', 'Пишіть на mail@example.com');
    press('Опублікувати');

    expect(await screen.findByText('Приберіть посилання, пошту чи телефон')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Опис' })).toBeInvalid();
  });

  it('refuses to empty a text of the source without asking the server', async () => {
    siteHas(text('media.title'), text('media.overview'));
    await openOverview();
    typeInto('Опис', '   ');
    press('Опублікувати');

    expect(
      await screen.findByText('Цей текст прийшов із джерела, його можна лише замінити'),
    ).toBeInTheDocument();
    expect(moderationApi.publish).not.toHaveBeenCalled();
  });

  it('asks before it removes our text and then returns the text of the source', async () => {
    siteHas(text('media.title'), ours('media.overview', 'Наш старий опис'));
    jest.mocked(moderationApi.publish).mockResolvedValue(saved('media.overview'));
    await openOverview();
    typeInto('Опис', '');
    press('Опублікувати');

    const question = await screen.findByRole('alertdialog', { name: 'Прибрати опис?' });
    expect(question).toHaveTextContent('Глядачі побачать текст джерела: «Текст джерела»');
    expect(moderationApi.publish).not.toHaveBeenCalled();
    fireEvent.click(within(question).getByRole('button', { name: 'Прибрати' }));

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sentRequest(0)?.changes).toEqual([
      { field: 'media.overview', seen: 'Наш старий опис', value: null },
    ]);
  });

  it('asks before it throws the draft away', async () => {
    siteHas(text('media.title'), text('media.overview'));
    await openOverview();
    typeInto('Опис', 'Наш опис');
    press('Скасувати');

    const question = await screen.findByRole('alertdialog', { name: 'Скинути зміни?' });
    expect(onClose).not.toHaveBeenCalled();
    fireEvent.click(within(question).getByRole('button', { name: 'Скинути' }));
    expect(onClose).toHaveBeenCalled();
  });

  it('closes at once when nothing was changed', async () => {
    siteHas(text('media.title'), text('media.overview'));
    await openOverview();
    press('Скасувати');

    expect(onClose).toHaveBeenCalled();
  });

  describe('when somebody else changed the text meanwhile', () => {
    const openConflict = async () => {
      siteHas(text('media.title'), text('media.overview'));
      await openOverview();
      typeInto('Опис', 'Наш опис');
      siteHas(text('media.title'), ours('media.overview', 'Опис Оксани'));
      apiAnswers('VALUE_CHANGED');
      press('Опублікувати');
      await screen.findByRole('heading', { name: 'Опис уже інший' });
    };

    it('shows both texts and who wrote the other one', async () => {
      await openConflict();

      const form = within(screen.getByRole('dialog', { name: MOVIE.title }));
      expect(form.getByText('Опис Оксани')).toBeInTheDocument();
      expect(screen.getByText('Наш опис')).toBeInTheDocument();
      expect(screen.getByText(/Зараз на сайті, oksana/)).toBeInTheDocument();
      expect(onClose).not.toHaveBeenCalled();
    });

    it('publishes over the text the person has now seen', async () => {
      await openConflict();
      jest.mocked(moderationApi.publish).mockResolvedValue(saved('media.overview'));
      press('Опублікувати мій');

      await waitFor(() => expect(onClose).toHaveBeenCalled());
      expect(sentRequest(1)?.changes).toEqual([
        { field: 'media.overview', seen: 'Опис Оксани', value: 'Наш опис' },
      ]);
      expect(sentRequest(1)?.clientKey).not.toBe(sentRequest(0)?.clientKey);
      expect(screen.getByText('На сторінці: Наш опис')).toBeInTheDocument();
    });

    it('leaves the text of the site and shows it on the page', async () => {
      await openConflict();
      press('Лишити той, що на сайті');

      expect(onClose).toHaveBeenCalled();
      expect(moderationApi.publish).toHaveBeenCalledTimes(1);
      expect(screen.getByText('На сторінці: Опис Оксани')).toBeInTheDocument();
    });

    it('returns to the form with the draft', async () => {
      await openConflict();
      press('Змінити мій текст');

      expect(await screen.findByRole('textbox', { name: 'Опис' })).toHaveValue('Наш опис');
    });
  });

  it('treats the same text from another person as already published', async () => {
    siteHas(text('media.title'), text('media.overview'));
    await openOverview();
    typeInto('Опис', 'Наш опис');
    siteHas(text('media.title'), ours('media.overview', 'Наш опис'));
    apiAnswers('VALUE_CHANGED');
    press('Опублікувати');

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(screen.getByText('На сторінці: Наш опис')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Повернути як було' })).not.toBeInTheDocument();
  });

  it('offers to load the texts again when they did not come', async () => {
    jest.mocked(moderationApi.getFixContext).mockRejectedValueOnce(new Error('offline'));
    renderWithProviders(<FixTitleDialog media={MOVIE} isOpen onClose={onClose} />);

    expect(await screen.findByText('Не вдалося завантажити текст')).toBeInTheDocument();
    siteHas(text('media.title', { text: 'Матриця' }), text('media.overview'));
    press('Спробувати ще раз');

    expect(await screen.findByText('Матриця')).toBeInTheDocument();
  });
});

describe('fixing the texts of an episode', () => {
  const onClose = jest.fn();
  const onPublished = jest.fn();

  const openEpisode = async () => {
    renderWithProviders(
      <FixEpisodeDialog
        mediaItemId="show"
        episode={{ seasonNumber: 1, number: 2, title: 'Pilot' }}
        isOpen
        onClose={onClose}
        onPublished={onPublished}
      />,
    );
    await screen.findByRole('textbox', { name: 'Назва' });
  };

  afterEach(() => {
    act(() => {
      forgetPublishedTexts();
      toast.clear();
    });
    jest.resetAllMocks();
  });

  it('sends only the changed text together with how the episode is recognized', async () => {
    siteHas(text('episode.title', { text: 'Pilot' }), text('episode.overview'));
    jest.mocked(moderationApi.publish).mockResolvedValue(saved('episode.title'));
    await openEpisode();
    typeInto('Назва', 'Пілот');
    press('Опублікувати');

    await waitFor(() =>
      expect(onPublished).toHaveBeenCalledWith(
        [
          {
            field: 'episode.title',
            revisionId: 'change-1',
            seq: 7,
            textBefore: 'Pilot',
            textAfter: 'Пілот',
          },
        ],
        false,
      ),
    );
    expect(sentRequest(0)).toMatchObject({
      episode: { seasonNumber: 1, episodeNumber: 2, anchor: ANCHOR },
      changes: [{ field: 'episode.title', seen: 'Pilot', value: 'Пілот' }],
    });
  });

  it('does not let the title be empty', async () => {
    siteHas(text('episode.title', { text: 'Pilot' }), text('episode.overview'));
    await openEpisode();
    typeInto('Назва', '');
    press('Опублікувати');

    expect(await screen.findByText('Назва не може бути порожньою')).toBeInTheDocument();
    expect(moderationApi.publish).not.toHaveBeenCalled();
  });

  it('asks to look again when the source has just renumbered the episodes', async () => {
    const movedAnchor = { ...ANCHOR, seasonSize: 9 };
    siteHas(text('episode.title', { text: 'Pilot' }), text('episode.overview'));
    await openEpisode();
    typeInto('Назва', 'Пілот');
    jest.mocked(moderationApi.getFixContext).mockResolvedValueOnce({
      anchor: movedAnchor,
      texts: [text('episode.title', { text: 'Second' }), text('episode.overview')],
    });
    apiAnswers('TARGET_CHANGED');
    press('Опублікувати');

    expect(await screen.findByText(/Номери серій щойно змінилися/)).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Назва' })).toHaveValue('Пілот');

    jest.mocked(moderationApi.publish).mockResolvedValue(saved('episode.title'));
    press('Опублікувати');
    await waitFor(() => expect(onPublished).toHaveBeenCalled());
    expect(sentRequest(1)).toMatchObject({
      episode: { anchor: movedAnchor },
      changes: [{ seen: 'Second', value: 'Пілот' }],
    });
  });
});

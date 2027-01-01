import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { forgetPublishedValues } from '@/entities/fix';
import {
  moderationApi,
  type FixContext,
  type FixableFact,
  type FixableText,
  type MediaType,
} from '@/shared/api';
import { TOUCH_MEDIA_QUERY } from '@/shared/config';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { FixTitleDialog } from '../fix-title-dialog';

jest.mock('next/navigation', () => ({
  usePathname: () => '/movies/dune',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { getFixContext: jest.fn(), publish: jest.fn(), revert: jest.fn() },
}));

const fact = (
  field: FixableFact['field'],
  sourceValue: string | null,
  ourValue?: string,
): FixableFact => ({
  field,
  value: ourValue ?? sourceValue,
  sourceValue,
  isOurs: ourValue !== undefined,
  changedBy: null,
});
const TAGLINE: FixableText = {
  field: 'media.tagline',
  text: null,
  sourceText: null,
  isOurs: false,
  canClear: false,
  maxLength: 150,
  changedBy: null,
};
const MOVIE_FACTS: Record<string, FixableFact> = {
  release: fact('media.releaseDate', '2024-02-27'),
  theatrical: fact('media.theatricalReleaseDate', '2024-03-01'),
  digital: fact('media.digitalReleaseDate', null),
  runtime: fact('media.runtime', '166'),
  age: fact('media.ageRating', null),
};
const contextOf = (facts: FixableFact[], changes: Partial<FixContext> = {}): FixContext => ({
  anchor: null,
  texts: [TAGLINE],
  pictures: [],
  facts,
  usCertification: 'PG-13',
  trailerCount: 0,
  ...changes,
});
const movieHas = (changes: Partial<typeof MOVIE_FACTS> = {}) =>
  jest
    .mocked(moderationApi.getFixContext)
    .mockResolvedValueOnce(
      contextOf(Object.values({ ...MOVIE_FACTS, ...changes }) as FixableFact[]),
    );
const sentChanges = (call = 0) => jest.mocked(moderationApi.publish).mock.calls[call]?.[0].changes;

describe('the form of dates and details', () => {
  const onClose = jest.fn();

  const openForm = async (type: MediaType = 'movie') => {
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
            media={{ mediaItemId: 'dune', type, title: 'Дюна' }}
            isOpen
            onClose={onClose}
            onFixMore={jest.fn()}
          />
          <ToastProvider />
        </I18nProvider>
      </QueryClientProvider>,
    );
    await waitFor(() => expect(screen.getByRole('button', { name: /^Дати/ })).toBeEnabled());
    fireEvent.click(screen.getByRole('button', { name: /^Дати/ }));
    await screen.findByRole('dialog', { name: 'Дати й деталі' });
  };
  const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
  const write = (name: string, value: string) =>
    fireEvent.change(screen.getByRole('textbox', { name }), { target: { value } });
  const dateInput = (name: string) => screen.getAllByRole('group', { name })[0] as HTMLElement;
  const publish = () => press('Опублікувати');

  beforeEach(() => {
    jest.spyOn(console, 'error').mockImplementation(() => {});
    jest.mocked(useAuth).mockReturnValue({
      user: { id: 'nadia' },
      isAuthenticated: true,
      canModerate: true,
      refreshUser: jest.fn(),
    } as never);
    jest.mocked(moderationApi.publish).mockResolvedValue({
      changes: [{ field: 'media.runtime', revisionId: 'change-1', seq: 2 }],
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

  it('names the details in the list before they are opened', async () => {
    movieHas({ age: fact('media.ageRating', null, '12+') });
    await openForm();

    expect(screen.getByText('27 лютого 2024 р., 2 год 46 хв, 12+')).toBeInTheDocument();
  });

  it('asks only what a show has', async () => {
    jest
      .mocked(moderationApi.getFixContext)
      .mockResolvedValueOnce(
        contextOf([fact('media.releaseDate', '2022-06-23'), MOVIE_FACTS.age as FixableFact]),
      );
    await openForm('show');

    expect(dateInput('Премʼєра')).toBeInTheDocument();
    expect(screen.getByRole('textbox', { name: 'Слоган' })).toBeInTheDocument();
    expect(screen.queryByText('У кіно')).not.toBeInTheDocument();
    expect(screen.queryByText('Тривалість, хвилин')).not.toBeInTheDocument();
  });

  it('publishes only what was changed', async () => {
    movieHas();
    await openForm();
    expect(screen.getByText('На TMDB для України немає, у США PG-13')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Опублікувати' })).toBeDisabled();

    write('Тривалість, хвилин', '155');
    expect(screen.getByText('2 год 35 хв')).toBeInTheDocument();
    expect(screen.getByText('На TMDB 166 хв')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('radio', { name: '12+' }));
    publish();

    await waitFor(() => expect(onClose).toHaveBeenCalledTimes(1));
    expect(sentChanges()).toEqual([
      { field: 'media.runtime', seen: '166', value: '155' },
      { field: 'media.ageRating', seen: null, value: '12+' },
    ]);
  });

  it('returns a detail to what the source says', async () => {
    movieHas({ runtime: fact('media.runtime', '166', '155') });
    await openForm();
    press('Повернути: Тривалість, хвилин');
    publish();

    await waitFor(() => expect(moderationApi.publish).toHaveBeenCalled());
    expect(sentChanges()).toEqual([{ field: 'media.runtime', seen: '155', value: null }]);
  });

  it('asks before removing a detail that the source does not have', async () => {
    movieHas({ age: fact('media.ageRating', null, '12+') });
    await openForm();
    press('Прибрати: Вікове обмеження');
    publish();

    const question = await screen.findByRole('alertdialog', {
      name: 'Прибрати вікове обмеження?',
    });
    expect(moderationApi.publish).not.toHaveBeenCalled();
    fireEvent.click(within(question).getByRole('button', { name: 'Прибрати' }));
    await waitFor(() =>
      expect(sentChanges()).toEqual([{ field: 'media.ageRating', seen: '12+', value: null }]),
    );
  });

  it.each([
    ['1660', 'Напишіть число від 1 до 999'],
    ['0', 'Напишіть число від 1 до 999'],
    ['дві', 'Напишіть число від 1 до 999'],
    ['', 'Це взято з TMDB, тож можна лише змінити'],
  ])('does not send the runtime "%s"', async (written, problem) => {
    movieHas();
    await openForm();
    write('Тривалість, хвилин', written);
    publish();

    expect(await screen.findByText(problem)).toBeInTheDocument();
    expect(moderationApi.publish).not.toHaveBeenCalled();
    write('Тривалість, хвилин', '150');
    expect(screen.queryByText(problem)).not.toBeInTheDocument();
  });

  it('keeps only the year when the day is unknown', async () => {
    movieHas({ release: fact('media.releaseDate', '1937-12-21') });
    await openForm();
    fireEvent.click(screen.getByRole('checkbox', { name: 'Знаю лише рік' }));
    expect(screen.getByRole('textbox', { name: 'Рік світової премʼєри' })).toHaveValue('1937');

    write('Рік світової премʼєри', '193');
    publish();
    expect(await screen.findByText('Напишіть рік чотирма цифрами')).toBeInTheDocument();
    write('Рік світової премʼєри', '1938');
    publish();

    await waitFor(() =>
      expect(sentChanges()).toEqual([
        { field: 'media.releaseDate', seen: '1937-12-21', value: '1938' },
      ]),
    );
  });

  it('goes back to the full date when the source is restored or the year is given up', async () => {
    movieHas({ release: fact('media.releaseDate', '1937-12-21', '1938') });
    await openForm();
    const checkbox = screen.getByRole('checkbox', { name: 'Знаю лише рік' });
    expect(checkbox).toBeChecked();
    press('Повернути: Світова премʼєра');

    expect(checkbox).not.toBeChecked();
    expect(dateInput('Світова премʼєра')).toBeInTheDocument();
  });

  it('does not offer a bare year for a release that is still ahead', async () => {
    movieHas({ release: fact('media.releaseDate', '2099-12-16') });
    await openForm();

    expect(screen.queryByRole('checkbox', { name: 'Знаю лише рік' })).not.toBeInTheDocument();
  });

  it('asks to finish a date that was written only in part', async () => {
    movieHas();
    await openForm();
    const [day] = within(dateInput('Онлайн')).getAllByRole('spinbutton');
    act(() => day?.focus());
    fireEvent.keyDown(day as HTMLElement, { key: 'ArrowUp' });
    fireEvent.keyUp(day as HTMLElement, { key: 'ArrowUp' });
    write('Тривалість, хвилин', '150');
    publish();

    expect(
      await screen.findByText('Допишіть дату: потрібні день, місяць і рік'),
    ).toBeInTheDocument();
    expect(moderationApi.publish).not.toHaveBeenCalled();
  });

  it('takes dates from the picker of the device on a touch screen', async () => {
    jest.spyOn(window, 'matchMedia').mockImplementation(
      (query) =>
        ({
          matches: query === TOUCH_MEDIA_QUERY,
          addEventListener: jest.fn(),
          removeEventListener: jest.fn(),
        }) as unknown as MediaQueryList,
    );
    movieHas();
    await openForm();
    const theatrical = screen.getByLabelText('У кіно');
    expect(theatrical).toHaveAttribute('type', 'date');
    fireEvent.change(theatrical, { target: { value: '2024-02-29' } });
    publish();

    await waitFor(() =>
      expect(sentChanges()).toEqual([
        { field: 'media.theatricalReleaseDate', seen: '2024-03-01', value: '2024-02-29' },
      ]),
    );
  });

  it('shows the reason when the server does not accept a date', async () => {
    movieHas();
    await openForm();
    jest.mocked(moderationApi.publish).mockRejectedValueOnce(
      new ApiError('INVALID_FIX_VALUE', 400, 'Refused', {
        field: 'media.runtime',
        problem: 'date_out_of_range',
      }),
    );
    write('Тривалість, хвилин', '150');
    publish();

    expect(
      await screen.findByText('Перевірте рік, фільмів із такого року немає'),
    ).toBeInTheDocument();
  });

  it('compares both versions when others changed the same details', async () => {
    movieHas();
    await openForm();
    jest
      .mocked(moderationApi.publish)
      .mockRejectedValueOnce(new ApiError('VALUE_CHANGED', 409, 'Refused'));
    movieHas({
      runtime: fact('media.runtime', '166', '150'),
      age: fact('media.ageRating', null, '16+'),
    });
    write('Тривалість, хвилин', '155');
    fireEvent.click(screen.getByRole('radio', { name: '12+' }));
    write('Слоган', 'Хай живуть бійці');
    publish();

    expect(
      await screen.findByRole('heading', { name: 'Кілька полів уже інші' }),
    ).toBeInTheDocument();
    for (const shown of ['150 хв', '155 хв', '16+', '12+']) {
      expect(screen.getByText(shown)).toBeInTheDocument();
    }
    press('Лишити те, що на сайті');
    await waitFor(() =>
      expect(sentChanges(1)).toEqual([
        { field: 'media.tagline', seen: null, value: 'Хай живуть бійці' },
      ]),
    );
  });
});

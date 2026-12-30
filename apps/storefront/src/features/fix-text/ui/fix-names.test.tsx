import { act, fireEvent, screen, waitFor, within } from '@testing-library/react';
import { toast } from '@heroui/react/toast';
import { forgetPublishedValues } from '@/entities/fix';
import { moderationApi, type FixableText } from '@/shared/api';
import {
  text,
  ours,
  siteHas,
  apiAnswers,
  saved,
  sentRequest,
  signedInAs,
  renderWithProviders,
  typeInto,
  press,
  TitleForm,
} from './fix-dialogs.testing';

jest.mock('next/navigation', () => ({
  usePathname: () => '/movies/matrix',
  useRouter: () => ({ push: jest.fn(), replace: jest.fn() }),
}));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { getFixContext: jest.fn(), publish: jest.fn(), revert: jest.fn() },
}));

beforeEach(() => signedInAs(true));

describe('fixing the names of a title', () => {
  const onClose = jest.fn();

  afterEach(() => {
    act(() => {
      forgetPublishedValues();
      toast.clear();
    });
    jest.resetAllMocks();
  });

  const names = (title: string, original: string | null, english: string | null = null) => [
    text('media.title', { text: title }),
    text('media.originalTitle', { text: original }),
    text('media.englishTitle', { text: english }),
    text('media.overview'),
  ];

  const openNames = async (...texts: FixableText[]) => {
    siteHas(...texts);
    renderWithProviders(<TitleForm text="media.title" onClose={onClose} />);
    await screen.findByRole('textbox', { name: 'Назва' });
  };

  it('edits the title together with the original that the page shows', async () => {
    await openNames(...names('Ведмідь', 'The Bear'));

    expect(screen.getByRole('textbox', { name: 'Оригінальна назва' })).toHaveValue('The Bear');
    expect(screen.getByRole('textbox', { name: 'Оригінальна назва' })).toHaveAccessibleDescription(
      'На сторінці вона під назвою.',
    );
    expect(screen.queryByRole('textbox', { name: 'Назва англійською' })).not.toBeInTheDocument();
  });

  it('explains the rules of the title over the form and keeps what is typed', async () => {
    await openNames(...names('Ведмідь', 'The Bear'));
    typeInto('Назва', 'Ведмедик');
    expect(screen.getAllByRole('button', { name: /^Правила/ })).toHaveLength(1);
    press('Правила. Якою має бути назва');
    const rules = await screen.findByRole('dialog', { name: 'Якою має бути назва' });
    fireEvent.click(within(rules).getByRole('button', { name: 'Закрити' }));

    await waitFor(() => expect(rules).not.toBeInTheDocument());
    expect(screen.getByRole('textbox', { name: 'Назва' })).toHaveValue('Ведмедик');
    expect(onClose).not.toHaveBeenCalled();
  });

  it('edits the English title when the original cannot be read here', async () => {
    await openNames(...names('Твоє імʼя', '君の名は。', 'Your Name.'));

    const english = screen.getByRole('textbox', { name: 'Назва англійською' });
    expect(english).toHaveValue('Your Name.');
    expect(english).toHaveAccessibleDescription(
      'В оригіналі «君の名は。». На сторінці під назвою стоїть англійська.',
    );
    expect(screen.queryByRole('textbox', { name: 'Оригінальна назва' })).not.toBeInTheDocument();
  });

  it('says why the second name is not on the page when it matches the title', async () => {
    await openNames(...names('Захар Беркут', 'Захар Беркут', 'The Rising Hawk'));

    expect(screen.getByRole('textbox', { name: 'Назва англійською' })).toHaveAccessibleDescription(
      'В оригіналі «Захар Беркут», як і в назві, тому на сторінці англійської немає.',
    );
  });

  it('lets a missing original be added and sends only what changed', async () => {
    jest.mocked(moderationApi.publish).mockResolvedValue(saved('media.originalTitle'));
    await openNames(...names('Ведмідь', null));
    typeInto('Оригінальна назва', 'The Bear');
    press('Опублікувати');

    await waitFor(() => expect(onClose).toHaveBeenCalled());
    expect(sentRequest(0)?.changes).toEqual([
      { field: 'media.originalTitle', seen: null, value: 'The Bear' },
    ]);
  });

  it('publishes both names at once and takes both back', async () => {
    jest
      .mocked(moderationApi.publish)
      .mockResolvedValue(saved('media.title', 'media.originalTitle'));
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    await openNames(...names('Ведмідь', 'The Bear'));
    typeInto('Назва', 'Ведмедик');
    typeInto('Оригінальна назва', 'The Bear Cub');
    press('Опублікувати');

    fireEvent.click(await screen.findByRole('button', { name: 'Повернути як було' }));
    await waitFor(() => expect(moderationApi.revert).toHaveBeenCalledTimes(2));
    expect(sentRequest(0)?.changes).toHaveLength(2);
  });

  it('names the original title when it asks to remove it', async () => {
    await openNames(
      text('media.title', { text: 'Ведмідь' }),
      ours('media.originalTitle', 'The Bear Cub'),
    );
    typeInto('Оригінальна назва', '');
    press('Опублікувати');

    expect(
      await screen.findByRole('alertdialog', { name: 'Прибрати оригінальну назву?' }),
    ).toBeInTheDocument();
  });

  it('asks once when both names are removed', async () => {
    await openNames(ours('media.title', 'Ведмедик'), ours('media.originalTitle', 'The Bear Cub'));
    typeInto('Назва', '');
    typeInto('Оригінальна назва', '');
    press('Опублікувати');

    expect(
      await screen.findByRole('alertdialog', { name: 'Прибрати обидві назви?' }),
    ).toBeInTheDocument();
  });

  it.each([
    [['Оригінальна назва'], 'Оригінальна назва вже інша'],
    [['Назва', 'Оригінальна назва'], 'Обидві назви вже інші'],
  ])('names what somebody else changed: %s', async (edited, heading) => {
    await openNames(...names('Ведмідь', 'The Bear'));
    edited.forEach((label) => typeInto(label, 'Мій варіант'));
    siteHas(ours('media.title', 'Ведмедик'), ours('media.originalTitle', 'The Bear Cub'));
    apiAnswers('VALUE_CHANGED');
    press('Опублікувати');

    expect(await screen.findByRole('heading', { name: heading })).toBeInTheDocument();
  });

  it('keeps the same fields when the original changes while the form is open', async () => {
    await openNames(...names('Ведмідь', 'The Bear'));
    typeInto('Оригінальна назва', 'The Bear Cub');
    siteHas(text('media.title', { text: 'Ведмідь' }), ours('media.originalTitle', '君の名は。'));
    apiAnswers('VALUE_CHANGED');
    press('Опублікувати');
    await screen.findByRole('heading', { name: 'Оригінальна назва вже інша' });
    press('Змінити мій текст');

    expect(await screen.findByRole('textbox', { name: 'Оригінальна назва' })).toHaveValue(
      'The Bear Cub',
    );
  });

  it('shows only the title when the server does not send the other names yet', async () => {
    await openNames(text('media.title', { text: 'Ведмідь' }), text('media.overview'));

    expect(screen.getAllByRole('textbox')).toHaveLength(1);
  });
});

import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider, toast } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { moderationApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { forgetPublishedTexts } from '../model/published-texts';
import type { PublishedFix } from '../model/use-fix-form';
import { PublishedNotice } from './published-notice';

jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  moderationApi: { revert: jest.fn() },
}));

const PLACE = { mediaItemId: 'show', episode: { seasonNumber: 1, episodeNumber: 2 } };
const PUBLISHED: PublishedFix[] = [
  {
    field: 'episode.title',
    revisionId: 'title-change',
    seq: 1,
    textBefore: 'Tracks',
    textAfter: 'Сліди',
  },
  {
    field: 'episode.overview',
    revisionId: 'overview-change',
    seq: 4,
    textBefore: null,
    textAfter: 'Опис',
  },
];

describe('PublishedNotice', () => {
  const onSettled = jest.fn();
  const undo = () => fireEvent.click(screen.getByRole('button', { name: 'Повернути як було' }));
  const revertedChanges = () =>
    jest.mocked(moderationApi.revert).mock.calls.map(([revisionId]) => revisionId);

  beforeEach(() => {
    jest.mocked(useAuth).mockReturnValue({ refreshUser: jest.fn() } as never);
    jest.spyOn(console, 'error').mockImplementation(() => {});
    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
          <PublishedNotice
            place={PLACE}
            published={PUBLISHED}
            isFirstEver={false}
            onSettled={onSettled}
          />
          <ToastProvider />
        </I18nProvider>
      </QueryClientProvider>,
    );
  });

  afterEach(() => {
    act(() => {
      forgetPublishedTexts();
      toast.clear();
    });
    jest.restoreAllMocks();
    jest.resetAllMocks();
  });

  it('takes back every text that was published together', async () => {
    jest.mocked(moderationApi.revert).mockResolvedValue({} as never);
    undo();

    await waitFor(() => expect(onSettled).toHaveBeenCalled());
    expect(revertedChanges()).toEqual(['title-change', 'overview-change']);
    expect(await screen.findByText('Повернули, як було')).toBeInTheDocument();
  });

  it('after a failure in the middle it goes on with the text that is left', async () => {
    jest
      .mocked(moderationApi.revert)
      .mockResolvedValueOnce({} as never)
      .mockRejectedValueOnce(new TypeError('Failed to fetch'))
      .mockResolvedValueOnce({} as never);
    undo();
    expect(await screen.findByText('Не вдалося повернути. Спробуйте ще раз.')).toBeInTheDocument();
    expect(onSettled).not.toHaveBeenCalled();
    undo();

    await waitFor(() => expect(onSettled).toHaveBeenCalled());
    expect(revertedChanges()).toEqual(['title-change', 'overview-change', 'overview-change']);
  });

  it('sends to the list of changes when the text was changed later', async () => {
    jest
      .mocked(moderationApi.revert)
      .mockRejectedValue(new ApiError('HISTORY_CHANGED', 409, 'Changed'));
    undo();

    expect(
      await screen.findByText('Після вас текст уже змінили. Подивіться в «Змінах».'),
    ).toBeInTheDocument();
    expect(onSettled).toHaveBeenCalled();
  });
});

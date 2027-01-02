import { fireEvent, render, screen } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { ToastProvider } from '@heroui/react/toast';
import { ApiError } from '@ratingo/web-core/api';
import { useAuth } from '@ratingo/web-core/auth';
import { moderationApi, type FixContext, type FixableText } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { useFixContext, usePublishedValue, useUndoToast } from '@/entities/fix';
import type { TitleText } from '../model/title-texts';
import { FixTitleTextDialog } from './fix-title-text-dialog';

export const ANCHOR = {
  originalTitle: 'Pilot',
  titleIsUnique: true,
  airDay: '2026-01-04',
  seasonSize: 8,
};
export const LIBRARY_LIST = ['library', 'lists', 'watching'];
const MOVIE = { mediaItemId: 'movie', title: 'Матриця' };

export const text = (
  field: FixableText['field'],
  changes: Partial<FixableText> = {},
): FixableText => ({
  field,
  text: 'Текст джерела',
  sourceText: 'Текст джерела',
  isOurs: false,
  canClear: false,
  maxLength: 150,
  changedBy: null,
  ...changes,
});
export const ours = (
  field: FixableText['field'],
  value: string,
  author: string | null = 'oksana',
) =>
  text(field, {
    text: value,
    isOurs: true,
    canClear: true,
    changedBy: { username: author, changedAt: '2026-12-28T10:00:00.000Z' },
  });

export const siteHas = (...texts: FixableText[]) => {
  const context: FixContext = {
    anchor: texts.some(({ field }) => field.startsWith('episode')) ? ANCHOR : null,
    texts,
    pictures: [],
    trailerCount: null,
    facts: [],
    usCertification: null,
  };
  jest.mocked(moderationApi.getFixContext).mockResolvedValueOnce(context);
};
export const apiAnswers = (code: string, details?: unknown) =>
  jest
    .mocked(moderationApi.publish)
    .mockRejectedValueOnce(new ApiError(code, 409, 'Refused', details));
export const saved = (...fields: FixableText['field'][]) => ({
  changes: fields.map((field, index) => ({ field, revisionId: `change-${index + 1}`, seq: 7 })),
});
export const sentRequest = (call: number) =>
  jest.mocked(moderationApi.publish).mock.calls[call]?.[0];

function ShownOverview() {
  return <p>На сторінці: {usePublishedValue(MOVIE, 'media.overview', 'Текст джерела')}</p>;
}

interface TitleFormProps {
  text: TitleText;
  onClose: () => void;
  onBack?: () => void;
}

export function TitleForm({ text: field, onClose, onBack = onClose }: TitleFormProps) {
  const context = useFixContext(MOVIE);
  const offerUndo = useUndoToast(MOVIE);
  if (!context.data) return null;

  return (
    <FixTitleTextDialog
      place={MOVIE}
      text={field}
      context={context}
      isOpen
      onPublished={(published, isFirstEver) => {
        onClose();
        offerUndo(published, { isFirstEver });
      }}
      onBack={onBack}
      onClose={onClose}
    />
  );
}

export const refreshUser = jest.fn();
export const signedInAs = (canModerate: boolean) =>
  jest.mocked(useAuth).mockReturnValue({
    user: { id: 'oksana' },
    isAuthenticated: true,
    canModerate,
    refreshUser,
  } as never);

export function renderWithProviders(dialog: React.ReactNode) {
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

export const typeInto = (label: string, value: string) =>
  fireEvent.change(screen.getByRole('textbox', { name: label }), { target: { value } });
export const press = (name: string) => fireEvent.click(screen.getByRole('button', { name }));

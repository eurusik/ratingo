import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { mediaImportApi, type ImportReviewSummary } from '@/shared/api';
import { I18nProvider, getDictionary, type Locale } from '@/shared/i18n';
import { ImportReviewHint } from './import-review-hint';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));

jest.mock('@/shared/api', () => ({
  mediaImportApi: { getReviewSummary: jest.fn(), dismissReviewHint: jest.fn() },
}));

function summary(overrides: Partial<ImportReviewSummary>): ImportReviewSummary {
  return { missingTitles: 0, showsWithoutProgress: 0, hintDismissed: false, ...overrides };
}

function renderHint(locale: Locale = 'uk') {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale={locale} dictionary={getDictionary(locale)}>
        <ImportReviewHint />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('ImportReviewHint', () => {
  afterEach(() => jest.clearAllMocks());

  it('says how many titles did not come through and links to the review', async () => {
    jest.mocked(mediaImportApi.getReviewSummary).mockResolvedValue(summary({ missingTitles: 37 }));
    renderHint();

    const hint = await screen.findByRole('complementary', { name: 'Розбір імпорту' });
    expect(hint).toHaveTextContent('З імпорту не перенеслось 37 тайтлів.');
    for (const link of screen.getAllByRole('link', { name: 'Розібрати імпорт' })) {
      expect(link).toHaveAttribute('href', '/settings/import/review');
    }
  });

  it('adds both kinds into one count', async () => {
    jest
      .mocked(mediaImportApi.getReviewSummary)
      .mockResolvedValue(summary({ missingTitles: 37, showsWithoutProgress: 12 }));
    renderHint();

    expect(await screen.findByText(/49 тайтлів з імпорту чекають розбору\./)).toBeInTheDocument();
  });

  it('talks about shows when only shows wait, in English too', async () => {
    jest
      .mocked(mediaImportApi.getReviewSummary)
      .mockResolvedValue(summary({ showsWithoutProgress: 1 }));
    renderHint('en');

    expect(
      await screen.findByText(/In 1 show from your import we don't know where you stopped\./),
    ).toBeInTheDocument();
  });

  it('shows nothing when nothing waits or the user closed it', async () => {
    jest
      .mocked(mediaImportApi.getReviewSummary)
      .mockResolvedValue(summary({ missingTitles: 5, hintDismissed: true }));
    renderHint();

    await waitFor(() => expect(mediaImportApi.getReviewSummary).toHaveBeenCalled());
    expect(screen.queryByRole('complementary')).toBeNull();
  });

  it('hides at once and remembers it when the cross is pressed', async () => {
    jest.mocked(mediaImportApi.getReviewSummary).mockResolvedValue(summary({ missingTitles: 2 }));
    jest.mocked(mediaImportApi.dismissReviewHint).mockResolvedValue(undefined);
    renderHint();

    fireEvent.click(await screen.findByRole('button', { name: 'Більше не показувати' }));

    await waitFor(() => expect(screen.queryByRole('complementary')).toBeNull());
    expect(mediaImportApi.dismissReviewHint).toHaveBeenCalledTimes(1);
  });

  it('comes back when closing it fails', async () => {
    jest.mocked(mediaImportApi.getReviewSummary).mockResolvedValue(summary({ missingTitles: 2 }));
    jest.mocked(mediaImportApi.dismissReviewHint).mockRejectedValue(new Error('offline'));
    renderHint();

    fireEvent.click(await screen.findByRole('button', { name: 'Більше не показувати' }));

    expect(await screen.findByRole('complementary')).toBeInTheDocument();
  });
});

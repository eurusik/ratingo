import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { fetchBrowseTotal } from '../api/browse-client';
import { DEFAULT_BROWSE_CATEGORY } from '../model/browse-category';
import type { BrowseFilters } from '../model/browse-state';
import { EmptyResults } from './empty-results';

jest.mock('../api/browse-client', () => ({ fetchBrowseTotal: jest.fn() }));

const uk = getDictionary('uk');
const { empty } = uk.browse;
const MANY_FILTERS: BrowseFilters = {
  genres: ['drama', 'komediya', 'kryminal', 'detektyv', 'multfilm', 'simeynyy'],
  yearFrom: 2035,
  yearTo: 2035,
};

function renderEmptyResults() {
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={uk}>
        <EmptyResults
          category={DEFAULT_BROWSE_CATEGORY}
          state={{ sort: 'recommended', filters: MANY_FILTERS }}
          yearPresets={[]}
          onChangeFilters={jest.fn()}
        />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('EmptyResults', () => {
  it('offers to remove the year even next to many genres', async () => {
    jest
      .mocked(fetchBrowseTotal)
      .mockImplementation((_slug, { filters }) =>
        Promise.resolve(filters.yearFrom === undefined ? 12 : 0),
      );

    renderEmptyResults();

    expect(await screen.findByRole('button', { name: /2035/ })).toBeInTheDocument();
    expect(screen.getByText(empty.body)).toBeInTheDocument();
  });

  it('promises nothing when no single filter helps', async () => {
    jest.mocked(fetchBrowseTotal).mockResolvedValue(0);

    renderEmptyResults();

    expect(await screen.findByText(empty.noSuggestion)).toBeInTheDocument();
    expect(screen.getAllByRole('button')).toHaveLength(1);
  });
});

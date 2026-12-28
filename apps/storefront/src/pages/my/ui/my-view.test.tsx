import { fireEvent, render, screen, within } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { MainTitleList } from '@/entities/library';
import { openSearch } from '@/features/search';
import { BROWSE_ROUTE, IMPORT_ROUTE } from '@/shared/config';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { MyView } from './my-view';

const auth = { user: { id: 'newcomer' }, isAuthenticated: true, isLoading: false };

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: () => auth }));
jest.mock('@/features/search', () => ({ openSearch: jest.fn() }));
jest.mock('@/widgets/header', () => ({ PhoneAccount: () => null }));
jest.mock('@/entities/notification', () => ({ useUnreadNotificationCount: () => 0 }));
jest.mock('@/shared/api', () => {
  const emptyPage = async () => ({ data: [], meta: { hasMore: false, total: 0 } });
  return {
    ...jest.requireActual<object>('@/shared/api'),
    calendarApi: { getRange: async () => ({ days: [] }) },
    mediaImportApi: { getReviewSummary: async () => ({ hintDismissed: true }) },
    peopleApi: { getFollowedIds: async () => [] },
    libraryApi: {
      getHistory: emptyPage,
      getViewingHistory: emptyPage,
      getSaved: emptyPage,
      getCaughtUp: emptyPage,
      getPaused: emptyPage,
      getDropped: emptyPage,
      getCounts: async () => ({
        watching: 0,
        paused: 0,
        dropped: 0,
        completed: 0,
        caughtUp: 0,
        forLater: 0,
        considering: 0,
      }),
    },
  };
});

const { my } = getDictionary('uk');

function renderNewcomer(list: MainTitleList) {
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
        <MyView list={list} />
      </I18nProvider>
    </QueryClientProvider>,
  );
}

describe('MyView for a viewer who has nothing yet', () => {
  it.each(['watching', 'plan', 'history'] as const)(
    'explains the empty %s list under the same list tabs',
    async (list) => {
      renderNewcomer(list);

      expect(await screen.findByRole('heading', { name: my[list].empty.title })).toBeVisible();
      expect(screen.getByRole('heading', { level: 2, name: my.lists[list] })).toBeInTheDocument();
      const [tabs] = screen
        .getAllByRole('navigation', { name: my.listsLabel })
        .filter((nav) => within(nav).queryAllByRole('link').length === 4);
      expect(within(tabs).getByRole('link', { current: 'page' })).toHaveTextContent(my.lists[list]);
    },
  );

  it('opens the search from the empty list of shows being watched', async () => {
    renderNewcomer('watching');

    fireEvent.click(await screen.findByRole('button', { name: my.watching.empty.action }));

    expect(openSearch).toHaveBeenCalledTimes(1);
  });

  it.each([
    { list: 'plan', href: BROWSE_ROUTE },
    { list: 'history', href: IMPORT_ROUTE },
  ] as const)('leads from the empty $list list to $href', async ({ list, href }) => {
    renderNewcomer(list);

    expect(await screen.findByRole('link', { name: my[list].empty.action })).toHaveAttribute(
      'href',
      href,
    );
  });
});

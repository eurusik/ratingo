import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { subscriptionsApi, type Subscription } from '@/shared/api';
import { I18nProvider, getDictionary, interpolate } from '@/shared/i18n';
import { NotificationsSection } from './notifications-section';

const auth = { user: { id: 'viewer' }, isAuthenticated: true };

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: () => auth }));
jest.mock('./push-device-card', () => ({ PushDeviceCard: () => null }));
jest.mock('../model/account-toggles', () => ({
  useAccountToggles: () => ({ isOn: () => true, toggle: jest.fn() }),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual<object>('@/shared/api'),
  subscriptionsApi: { list: jest.fn() },
}));

const uk = getDictionary('uk');

const ANDOR = {
  mediaItemId: 'andor',
  trigger: 'new_episode',
  mediaSummary: { type: 'show', slug: 'andor', title: 'Андор', poster: null },
} as unknown as Subscription;

function page(data: Subscription[]) {
  return { data, meta: { hasMore: false } } as never;
}

describe('followed titles', () => {
  it('claims nothing about a new query until its answer arrives', async () => {
    jest
      .mocked(subscriptionsApi.list)
      .mockImplementation(async (query) => page(query?.q ? [] : [ANDOR]));
    render(
      <QueryClientProvider client={new QueryClient()}>
        <I18nProvider locale="uk" dictionary={uk}>
          <NotificationsSection />
        </I18nProvider>
      </QueryClientProvider>,
    );
    await screen.findByText('Андор');
    const search = screen.getByRole('searchbox');
    const noMatch = (query: string) => interpolate(uk.settings.notifications.noMatch, { query });

    fireEvent.change(search, { target: { value: 'щщщ' } });
    expect(await screen.findByText(noMatch('щщщ'))).toBeInTheDocument();

    jest.mocked(subscriptionsApi.list).mockReturnValue(new Promise(() => undefined));
    fireEvent.change(search, { target: { value: 'Андор' } });
    await waitFor(() =>
      expect(subscriptionsApi.list).toHaveBeenLastCalledWith(
        expect.objectContaining({ q: 'Андор' }),
      ),
    );

    expect(screen.queryByText(noMatch('Андор'))).not.toBeInTheDocument();
  });
});

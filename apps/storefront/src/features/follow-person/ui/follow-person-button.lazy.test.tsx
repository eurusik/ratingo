import type { ReactNode } from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { peopleApi } from '@/shared/api';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { FollowPersonButton } from './follow-person-button';
import { FollowSettingsDialog } from './follow-settings-dialog';

jest.mock('@ratingo/web-core/auth', () => ({
  useAuth: () => ({ isAuthenticated: true, isLoading: false, user: { id: 'user-1' } }),
}));
jest.mock('@/shared/api', () => ({
  ...jest.requireActual('@/shared/api'),
  peopleApi: { getFollowedIds: jest.fn(), getFollow: jest.fn() },
}));
jest.mock('./follow-settings-dialog', () => ({ FollowSettingsDialog: jest.fn(() => null) }));

const uk = getDictionary('uk');

function renderButtons(count: number) {
  const queryClient = new QueryClient();
  const wrapper = ({ children }: { children: ReactNode }) => (
    <QueryClientProvider client={queryClient}>
      <I18nProvider locale="uk" dictionary={uk}>
        {children}
      </I18nProvider>
    </QueryClientProvider>
  );
  return render(
    <>
      {Array.from({ length: count }, (_, index) => (
        <FollowPersonButton
          key={index}
          person={{ tmdbId: 137427 + index, name: `Людина ${index}` }}
          groups={[{ group: 'acting', total: 4, movies: 4, shows: 0, upcoming: 0 }]}
          defaultGroup="acting"
        />
      ))}
    </>,
    { wrapper },
  );
}

describe('FollowPersonButton settings dialog', () => {
  it('stays unmounted for buttons whose settings were never opened', async () => {
    jest.mocked(peopleApi.getFollowedIds).mockResolvedValue([137427, 137428, 137429]);
    renderButtons(3);
    const following = await screen.findAllByRole('button', { name: uk.followPerson.following });
    expect(FollowSettingsDialog).not.toHaveBeenCalled();

    fireEvent.click(following[1]);

    await waitFor(() => expect(FollowSettingsDialog).toHaveBeenCalled());
    const people = jest.mocked(FollowSettingsDialog).mock.calls.map(([props]) => props.person.name);
    expect(new Set(people)).toEqual(new Set(['Людина 1']));
  });
});

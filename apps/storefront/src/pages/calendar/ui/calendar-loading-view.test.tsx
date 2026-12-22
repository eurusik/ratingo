import { fireEvent, render, screen } from '@testing-library/react';
import { useAuth } from '@ratingo/web-core/auth';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { CalendarLoadingView } from './calendar-loading-view';

let search = '';
const push = jest.fn();

jest.mock('next/navigation', () => ({
  useSearchParams: () => new URLSearchParams(search),
  useRouter: () => ({ push }),
}));
jest.mock('@/widgets/header', () => ({ PhoneAccount: () => null }));
jest.mock('@ratingo/web-core/auth', () => ({ useAuth: jest.fn() }));

const TODAY = '2026-11-12';
const copy = getDictionary('uk').calendar;

function renderLoading(auth: { user: { id: string } | null; isLoading: boolean }) {
  jest.mocked(useAuth).mockReturnValue(auth as ReturnType<typeof useAuth>);
  render(
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      <CalendarLoadingView today={TODAY} label="Завантаження" />
    </I18nProvider>,
  );
}

describe('CalendarLoadingView', () => {
  beforeAll(() => {
    Element.prototype.getAnimations ??= () => [];
  });

  beforeEach(() => {
    search = '';
    push.mockClear();
  });

  it('shows the real type switch with the type from the address', () => {
    search = '?type=movie';
    renderLoading({ user: null, isLoading: false });

    expect(screen.getByRole('link', { name: copy.types.movie })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: copy.types.show })).not.toHaveAttribute('aria-current');
  });

  it('opens the other type when it is picked while the page loads', () => {
    renderLoading({ user: null, isLoading: false });

    const movieLink = screen.getByRole('link', { name: copy.types.movie });
    fireEvent.click(movieLink);

    expect(push).toHaveBeenCalledWith(movieLink.getAttribute('href'));
  });

  it('shows the mode a guest will get while the list is still loading', () => {
    renderLoading({ user: null, isLoading: false });

    expect(screen.getAllByRole('button', { name: copy.modes.all })[0]).toHaveAttribute(
      'aria-pressed',
      'true',
    );
    expect(screen.getByText('Завантаження')).toHaveAttribute('role', 'status');
  });

  it('keeps the mode pills as a skeleton while a signed-in mode is unresolved', () => {
    renderLoading({ user: { id: 'user-1' }, isLoading: false });

    expect(screen.queryByRole('button', { name: copy.modes.all })).not.toBeInTheDocument();
    expect(screen.getByText('Завантаження')).toHaveAttribute('role', 'status');
  });
});

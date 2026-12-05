import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { openSearch } from '@/features/search';
import { MobileDock } from './mobile-dock';

let pathname = '/browse/movies';
jest.mock('next/navigation', () => ({
  usePathname: () => pathname,
}));

type MockLinkProps = AnchorHTMLAttributes<HTMLAnchorElement> & {
  prefetch?: boolean;
  onNavigate?: () => void;
};

jest.mock('next/link', () => ({
  __esModule: true,
  default: ({ href, children, prefetch, onNavigate, onClick, ...props }: MockLinkProps) => (
    <a
      href={href}
      {...props}
      data-prefetch={prefetch === undefined ? 'auto' : String(prefetch)}
      onClick={(event: MouseEvent<HTMLAnchorElement>) => {
        onClick?.(event);
        if (event.defaultPrevented) return;
        event.preventDefault();
        onNavigate?.();
      }}
    >
      {children}
    </a>
  ),
}));

jest.mock('@/features/search', () => ({ openSearch: jest.fn() }));

let unreadCount = 0;
jest.mock('@/entities/notification', () => ({
  useUnreadNotificationCount: () => unreadCount,
}));

const uk = getDictionary('uk');

function dock() {
  return (
    <I18nProvider locale="uk" dictionary={uk}>
      <MobileDock />
    </I18nProvider>
  );
}

function renderDock() {
  return render(dock());
}

describe('MobileDock', () => {
  beforeEach(() => {
    unreadCount = 0;
    pathname = '/browse/movies';
  });

  it('lists the four sections and marks the active one', () => {
    renderDock();

    const navigation = screen.getByRole('navigation', { name: uk.nav.label });
    const items = [...navigation.querySelectorAll('a, button')].map((item) => item.textContent);
    expect(items).toEqual([uk.nav.today, uk.nav.browse, uk.nav.calendar, uk.nav.my]);
    expect(screen.getByRole('link', { name: uk.nav.browse })).toHaveAttribute(
      'aria-current',
      'page',
    );
    expect(screen.getByRole('link', { name: uk.nav.today })).not.toHaveAttribute('aria-current');
    expect(screen.getByRole('button', { name: uk.nav.search })).toBeInTheDocument();
  });

  it('opens the shared search', () => {
    renderDock();

    fireEvent.click(screen.getByRole('button', { name: uk.nav.search }));

    expect(openSearch).toHaveBeenCalledTimes(1);
  });

  it('puts an unread dot on My when notifications wait', () => {
    unreadCount = 3;
    renderDock();

    expect(screen.getByRole('link', { name: uk.nav.myUnread })).toHaveAttribute('href', '/my');
  });

  it('highlights a tapped tab before its page arrives', () => {
    const { rerender } = renderDock();
    const browse = screen.getByRole('link', { name: uk.nav.browse });
    const my = screen.getByRole('link', { name: uk.nav.my });

    fireEvent.click(my);

    expect(my).toHaveAttribute('data-highlighted');
    expect(browse).not.toHaveAttribute('data-highlighted');
    expect(browse).toHaveAttribute('aria-current', 'page');

    pathname = '/my';
    rerender(dock());

    expect(my).toHaveAttribute('data-highlighted');
    expect(my).toHaveAttribute('aria-current', 'page');
  });

  it('falls back to the current page once the route moves elsewhere', () => {
    const { rerender } = renderDock();

    fireEvent.click(screen.getByRole('link', { name: uk.nav.my }));
    pathname = '/calendar';
    rerender(dock());

    expect(screen.getByRole('link', { name: uk.nav.calendar })).toHaveAttribute('data-highlighted');
    expect(screen.getByRole('link', { name: uk.nav.my })).not.toHaveAttribute('data-highlighted');
  });

  it('lights the page the user returns to, not the tab tapped before', () => {
    pathname = '/';
    const { rerender } = renderDock();

    fireEvent.click(screen.getByRole('link', { name: uk.nav.my }));
    pathname = '/my';
    rerender(dock());
    pathname = '/';
    rerender(dock());

    expect(screen.getByRole('link', { name: uk.nav.today })).toHaveAttribute('data-highlighted');
    expect(screen.getByRole('link', { name: uk.nav.my })).not.toHaveAttribute('data-highlighted');
  });

  it('prefetches the whole of My but leaves heavier tabs to the default', () => {
    renderDock();

    expect(screen.getByRole('link', { name: uk.nav.my })).toHaveAttribute('data-prefetch', 'true');
    expect(screen.getByRole('link', { name: uk.nav.calendar })).toHaveAttribute(
      'data-prefetch',
      'auto',
    );
  });
});

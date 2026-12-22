import type { AnchorHTMLAttributes, MouseEvent } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { openSearch } from '@/features/search';
import { MobileDock } from './mobile-dock';

let pathname = '/browse/movies';
const push = jest.fn();
jest.mock('next/navigation', () => ({
  usePathname: () => pathname,
  useRouter: () => ({ push }),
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

const warmCalendar = jest.fn();
jest.mock('@/pages/calendar', () => ({
  useWarmCalendar: (isEnabled: boolean) => warmCalendar(isEnabled),
}));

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
    push.mockClear();
    warmCalendar.mockClear();
    window.history.replaceState(null, '', pathname);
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

  it('warms the other tabs only after the visitor interacts and the page goes idle', () => {
    jest.useFakeTimers();
    try {
      renderDock();
      const calendar = screen.getByRole('link', { name: uk.nav.calendar });

      act(() => jest.advanceTimersByTime(10_000));
      expect(calendar).toHaveAttribute('data-prefetch', 'auto');
      expect(warmCalendar).not.toHaveBeenCalledWith(true);

      act(() => {
        window.dispatchEvent(new Event('scroll'));
      });
      act(() => jest.advanceTimersByTime(3_000));

      expect(calendar).toHaveAttribute('data-prefetch', 'true');
      expect(warmCalendar).toHaveBeenLastCalledWith(true);
    } finally {
      jest.useRealTimers();
    }
  });

  it('warms the other tabs right at launch in the installed app', () => {
    jest.useFakeTimers();
    const matchMedia = jest
      .spyOn(window, 'matchMedia')
      .mockReturnValue({ matches: true } as MediaQueryList);
    try {
      renderDock();
      act(() => jest.advanceTimersByTime(300));

      expect(screen.getByRole('link', { name: uk.nav.browse })).toHaveAttribute(
        'data-prefetch',
        'true',
      );
      expect(warmCalendar).toHaveBeenLastCalledWith(true);
    } finally {
      matchMedia.mockRestore();
      jest.useRealTimers();
    }
  });

  it('opens a tab without letting the browser scroll it', () => {
    renderDock();

    fireEvent.click(screen.getByRole('link', { name: uk.nav.calendar }));

    expect(push).toHaveBeenCalledWith('/calendar', { scroll: false });
  });

  it('returns to the place a tab was left at', () => {
    pathname = '/my';
    window.history.replaceState(null, '', '/my?list=people');
    const { rerender } = renderDock();

    fireEvent.click(screen.getByRole('link', { name: uk.nav.browse }));
    pathname = '/browse';
    window.history.replaceState(null, '', '/browse');
    rerender(dock());
    fireEvent.click(screen.getByRole('link', { name: uk.nav.my }));

    expect(push).toHaveBeenLastCalledWith('/my?list=people', { scroll: false });
  });

  it('takes the root of the current tab when it is tapped again deeper inside', () => {
    renderDock();

    fireEvent.click(screen.getByRole('link', { name: uk.nav.browse }));

    expect(push).toHaveBeenCalledWith('/browse', { scroll: false });
  });

  it('moves the indicator under the tapped tab before its page arrives', () => {
    const { container } = renderDock();
    const indicator = container.querySelector<HTMLElement>('[data-tab-indicator]');

    expect(indicator?.style.getPropertyValue('--tab-index')).toBe('1');

    fireEvent.click(screen.getByRole('link', { name: uk.nav.my }));

    expect(indicator?.style.getPropertyValue('--tab-index')).toBe('3');
    expect(indicator).toHaveClass('opacity-100');
  });

  it('hides the indicator on pages outside the tabs', () => {
    pathname = '/shows/the-bear';
    const { container } = renderDock();

    expect(container.querySelector('[data-tab-indicator]')).toHaveClass('opacity-0');
  });
});

import type { ReactNode } from 'react';
import { fireEvent, render, screen } from '@testing-library/react';
import { useUnreadNotificationCount } from '@/entities/notification';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { useMainListCount } from '../model/list-counts';
import { LibraryNav } from './library-nav';

jest.mock('@/entities/notification', () => ({ useUnreadNotificationCount: jest.fn() }));
jest.mock('../model/list-counts', () => ({ useMainListCount: jest.fn() }));

const COUNTS = { watching: 12, people: 5, plan: 34, history: 120 } as const;

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      {children}
    </I18nProvider>
  );
}

describe('LibraryNav', () => {
  it('lists people second with the number of people followed', () => {
    jest.mocked(useUnreadNotificationCount).mockReturnValue(0);
    jest.mocked(useMainListCount).mockReturnValue((list) => COUNTS[list]);

    render(<LibraryNav current="people" />, { wrapper: Wrapper });

    const links = screen.getAllByRole('link');
    expect(links.slice(0, 4).map((link) => link.textContent)).toEqual([
      'Дивлюсь12',
      'Люди5',
      'Хочу подивитись34',
      'Переглянуті120',
    ]);
    expect(links[1]).toHaveAttribute('href', '/my?list=people');
    expect(links[1]).toHaveAttribute('aria-current', 'page');
  });

  it('names the statistics as the open page and lets the lists open as pages from there', () => {
    jest.mocked(useUnreadNotificationCount).mockReturnValue(0);
    jest.mocked(useMainListCount).mockReturnValue((list) => COUNTS[list]);
    const pushState = jest.spyOn(window.history, 'pushState');

    render(<LibraryNav current="stats" />, { wrapper: Wrapper });

    const statistics = screen.getByRole('link', { name: 'Статистика' });
    expect(statistics).toHaveAttribute('href', '/my/stats');
    expect(statistics).toHaveAttribute('aria-current', 'page');

    fireEvent.click(screen.getByRole('link', { name: /Дивлюсь/ }));
    expect(pushState).not.toHaveBeenCalled();
  });
});

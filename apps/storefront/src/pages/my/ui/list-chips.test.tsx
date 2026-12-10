import type { ReactNode } from 'react';
import { render, screen, within } from '@testing-library/react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { useMainListCount } from '@/widgets/library-nav';
import { ListChips } from './list-chips';

jest.mock('@/widgets/library-nav', () => ({ useMainListCount: jest.fn() }));

const COUNTS = { watching: 12, people: 5, plan: 34, history: 120 } as const;

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      {children}
    </I18nProvider>
  );
}

describe('ListChips', () => {
  it('puts people right after the shows the viewer is watching', () => {
    jest.mocked(useMainListCount).mockReturnValue((list) => COUNTS[list]);

    render(<ListChips current="people" />, { wrapper: Wrapper });

    const chips = within(screen.getByRole('navigation', { name: 'Мої списки' })).getAllByRole(
      'link',
    );
    expect(chips.map((chip) => chip.textContent)).toEqual([
      'Дивлюсь12',
      'Люди5',
      'Хочу подивитись34',
      'Переглянуті120',
    ]);
    expect(screen.getByRole('link', { current: 'page' })).toHaveAttribute(
      'href',
      '/my?list=people',
    );
  });

  it('shows a chip without its count until that count loads', () => {
    jest
      .mocked(useMainListCount)
      .mockReturnValue((list) => (list === 'people' ? undefined : COUNTS[list]));

    render(<ListChips current="watching" />, { wrapper: Wrapper });

    expect(screen.getByRole('link', { name: 'Люди' })).toBeInTheDocument();
  });
});

import type { ReactNode } from 'react';
import { act, render, screen } from '@testing-library/react';
import { Pause } from 'lucide-react';
import { I18nProvider, getDictionary } from '@/shared/i18n';
import { MediaCard } from './media-card';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

function Wrapper({ children }: { children: ReactNode }) {
  return (
    <I18nProvider locale="uk" dictionary={getDictionary('uk')}>
      {children}
    </I18nProvider>
  );
}

const onPause = jest.fn();

function renderCard() {
  render(
    <MediaCard
      href="/shows/severance"
      title="Розрив"
      identity="С2 · Е3"
      details={<span>С2 · Е3</span>}
      action={<button type="button">Позначити</button>}
      menu={{
        label: 'Ще дії: Розрив',
        items: [{ id: 'pause', label: 'Відкласти', icon: Pause, onAction: onPause }],
      }}
    />,
    { wrapper: Wrapper },
  );
}

describe('MediaCard', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('links the poster and the title to the page and keeps the action apart', () => {
    renderCard();
    const link = screen.getByRole('link', { name: /Розрив/ });
    expect(link).toHaveAttribute('href', '/shows/severance');
    expect(link).not.toContainElement(screen.getByRole('button', { name: 'Позначити' }));
  });

  it('opens the menu sheet on a long press', () => {
    renderCard();
    const link = screen.getByRole('link', { name: /Розрив/ });

    const touch = new MouseEvent('pointerdown', { bubbles: true, cancelable: true });
    Object.assign(touch, { pointerId: 1, isPrimary: true, pointerType: 'touch' });
    act(() => {
      link.dispatchEvent(touch);
    });
    act(() => {
      jest.advanceTimersByTime(600);
    });

    expect(screen.getByRole('dialog', { name: 'Розрив' })).toBeInTheDocument();
  });
});

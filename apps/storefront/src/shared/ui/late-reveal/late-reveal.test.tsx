import { act, render, screen } from '@testing-library/react';
import { LATE_REVEAL_MS, LateReveal } from './late-reveal';

describe('LateReveal', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('shows its content only once the wait gets noticeable', () => {
    render(<LateReveal>Завантажуємо</LateReveal>);

    act(() => jest.advanceTimersByTime(LATE_REVEAL_MS - 1));
    expect(screen.queryByText('Завантажуємо')).not.toBeInTheDocument();

    act(() => jest.advanceTimersByTime(1));
    expect(screen.getByText('Завантажуємо')).toBeInTheDocument();
  });
});

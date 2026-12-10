import { render, screen } from '@testing-library/react';
import { PersonSkeleton } from './person-skeleton';

describe('PersonSkeleton', () => {
  it('announces loading once and keeps the placeholders away from screen readers', () => {
    render(<PersonSkeleton label="Завантаження…" />);

    expect(screen.getByRole('status')).toHaveTextContent('Завантаження…');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });

  it('keeps room for the follow hint a guest sees under the button', () => {
    const { container } = render(<PersonSkeleton label="Завантаження…" />);
    const actions = container.querySelector('[class*="grid-area:actions"]');
    const followBlock = actions?.firstElementChild;

    expect(followBlock?.children).toHaveLength(2);
    expect(followBlock?.lastElementChild).toHaveClass('h-[1.5em]', 'text-[13px]');
  });
});

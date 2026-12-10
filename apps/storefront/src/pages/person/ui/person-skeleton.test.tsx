import { render, screen } from '@testing-library/react';
import { PersonSkeleton } from './person-skeleton';

describe('PersonSkeleton', () => {
  it('announces loading once and keeps the placeholders away from screen readers', () => {
    render(<PersonSkeleton label="Завантаження…" />);

    expect(screen.getByRole('status')).toHaveTextContent('Завантаження…');
    expect(screen.queryByRole('list')).not.toBeInTheDocument();
  });
});

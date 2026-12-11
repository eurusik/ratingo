import { fireEvent, render, screen } from '@testing-library/react';
import { CalendarDays, Library } from 'lucide-react';
import { RailEndTile } from './rail-end-tile';

jest.mock('next/navigation', () => ({ useRouter: () => ({ push: jest.fn() }) }));

describe('RailEndTile', () => {
  it('links with its label, names the target when asked and reports the open', () => {
    const onOpen = jest.fn();
    render(
      <RailEndTile
        href="/my"
        icon={Library}
        size="card"
        label="Ще 4 серіали"
        ariaLabel="Ще 4 серіали в «Дивлюсь»"
        onOpen={onOpen}
      />,
    );

    const tile = screen.getByRole('link', { name: 'Ще 4 серіали в «Дивлюсь»' });
    expect(tile).toHaveAttribute('href', '/my');
    expect(tile).toHaveClass('h-31', 'w-28', 'border-dashed');
    fireEvent.click(tile);
    expect(onOpen).toHaveBeenCalled();
  });

  it('keeps the poster-sized tile for the release rails', () => {
    render(
      <RailEndTile
        href="/calendar"
        icon={CalendarDays}
        label="Що ще виходить"
        onOpen={jest.fn()}
      />,
    );
    expect(screen.getByRole('link', { name: 'Що ще виходить' })).toHaveClass('h-36', 'w-24');
  });
});

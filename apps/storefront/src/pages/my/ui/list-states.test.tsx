import { render } from '@testing-library/react';
import { MAIN_LIBRARY_LISTS } from '@/entities/library';
import { ChipsSkeleton } from './list-states';

describe('ChipsSkeleton', () => {
  it('draws one pill per list chip', () => {
    const { container } = render(<ChipsSkeleton />);

    expect(container.querySelectorAll('.skeleton')).toHaveLength(MAIN_LIBRARY_LISTS.length);
  });
});

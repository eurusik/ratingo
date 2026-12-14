import { render, screen } from '@testing-library/react';
import { OriginalTitleLine } from './original-title-line';

describe('OriginalTitleLine', () => {
  it('shows the original title in its own language and keeps browser translation off it', () => {
    render(<OriginalTitleLine title="Only Murders in the Building" />);

    const line = screen.getByText('Only Murders in the Building');
    expect(line).toHaveAttribute('lang', 'en');
    expect(line).toHaveAttribute('translate', 'no');
    expect(line.tagName).toBe('P');
  });

  it('renders nothing without an original title', () => {
    const { container } = render(<OriginalTitleLine />);

    expect(container).toBeEmptyDOMElement();
  });
});

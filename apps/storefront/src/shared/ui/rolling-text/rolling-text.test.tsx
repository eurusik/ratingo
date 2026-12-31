import { act, render, screen } from '@testing-library/react';
import { RollingDigits, RollingLine } from './rolling-text';

describe('RollingDigits', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('is plain text at rest', () => {
    const { container } = render(<RollingDigits text="С4 Е9" direction="up" />);
    expect(container.firstElementChild).toHaveTextContent('С4 Е9');
    expect(container.querySelectorAll('[aria-hidden]')).toHaveLength(0);
  });

  it('rolls the changed digits up with a crossfade for reduced motion, then settles', () => {
    const { container, rerender } = render(<RollingDigits text="С4 Е9" direction="up" />);
    rerender(<RollingDigits text="С4 Е10" direction="up" />);

    const [grownSlot, leaving] = container.querySelectorAll('[aria-hidden]');
    expect(grownSlot).toBeEmptyDOMElement();
    expect(grownSlot!.parentElement).toHaveClass('motion-safe:animate-digit-grow');
    expect(leaving).toHaveTextContent('9');
    expect(leaving).toHaveClass(
      'motion-safe:animate-digit-out-up',
      'motion-reduce:animate-fade-out',
    );
    const arriving = screen.getByText('0');
    expect(arriving).toHaveClass(
      'motion-safe:animate-digit-in-up',
      'motion-reduce:animate-fade-in',
    );
    expect(arriving).toHaveStyle({ animationDelay: '105ms' });

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(container.firstElementChild).toHaveTextContent('С4 Е10');
    expect(container.querySelectorAll('[aria-hidden]')).toHaveLength(0);
  });

  it('rolls down when asked, as undo does', () => {
    const { container, rerender } = render(<RollingDigits text="С4 Е10" direction="down" />);
    rerender(<RollingDigits text="С4 Е9" direction="down" />);
    expect(container.querySelector('[aria-hidden]')).toHaveClass(
      'motion-safe:animate-digit-out-down',
    );
  });
});

describe('RollingDigits with a changed word', () => {
  const animate = jest.fn();
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
  });
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('stays inside the line of text and changes its width smoothly', () => {
    const { container, rerender } = render(<RollingDigits text="1 сезон" direction="up" />);
    rerender(<RollingDigits text="2 сезони" direction="up" />);

    const frame = container.firstElementChild!;
    expect(frame).toHaveClass('inline-block', 'whitespace-nowrap');
    expect(frame.querySelector('[aria-hidden]')).toHaveTextContent('1 сезон');
    expect(frame.querySelector('[aria-hidden]')).toHaveClass('absolute');
    expect(animate).toHaveBeenCalledTimes(1);

    act(() => {
      jest.advanceTimersByTime(1000);
    });
    expect(container.firstElementChild).toHaveTextContent('2 сезони');
    expect(container.querySelectorAll('[aria-hidden]')).toHaveLength(0);
  });
});

describe('RollingLine', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('rolls the old line out and the new one in at the same moment, and only fades under reduced motion', () => {
    const { container, rerender } = render(
      <RollingLine id="a" direction="up" delayMs={620}>
        Ще 1 серія
      </RollingLine>,
    );
    rerender(
      <RollingLine id="b" direction="up" delayMs={620}>
        Наздогнав
      </RollingLine>,
    );

    const leaving = container.querySelector('[aria-hidden]')!;
    expect(leaving).toHaveTextContent('Ще 1 серія');
    expect(leaving).toHaveClass(
      'motion-safe:animate-line-out-up',
      'motion-reduce:animate-fade-out',
    );
    expect(leaving).toHaveStyle({ animationDelay: '620ms' });
    expect(screen.getByText('Наздогнав')).toHaveStyle({ animationDelay: '620ms' });

    act(() => {
      jest.advanceTimersByTime(1100);
    });
    expect(container.querySelector('[aria-hidden]')).toBeNull();
  });
});

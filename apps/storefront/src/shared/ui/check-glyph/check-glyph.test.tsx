import { fireEvent, render } from '@testing-library/react';
import { CheckGlyph } from './check-glyph';

function animated(container: HTMLElement): string[] {
  return [...container.querySelectorAll('[class*="animate-check"]')].map(
    (element) => element.getAttribute('class')!.match(/animate-check-[a-z-]+/)![0],
  );
}

function endAnimation(element: Element, animationName: string) {
  const event = new Event('animationend', { bubbles: true });
  Object.defineProperty(event, 'animationName', { value: animationName });
  fireEvent(element, event);
}

describe('CheckGlyph', () => {
  it('stays still without a motion, so remounts and bulk changes never animate', () => {
    const { container, rerender } = render(<CheckGlyph isOn={false} tone="accent" />);
    expect(animated(container)).toEqual([]);

    rerender(<CheckGlyph isOn tone="accent" />);
    expect(animated(container)).toEqual([]);
  });

  it('draws the ring clockwise, then fills and ticks when it turns on', () => {
    const { container } = render(<CheckGlyph isOn tone="accent" motion="draw" />);

    expect(animated(container)).toEqual([
      'animate-check-fill',
      'animate-check-ring-draw',
      'animate-check-tick',
    ]);
  });

  it('undraws the ring when it turns off', () => {
    const { container } = render(<CheckGlyph isOn={false} tone="success" motion="undraw" />);

    expect(animated(container)).toEqual(['animate-check-ring-undraw']);
  });

  it('ignores a motion that does not match the state', () => {
    const { container } = render(<CheckGlyph isOn={false} tone="accent" motion="draw" />);

    expect(animated(container)).toEqual([]);
  });

  it('reports the end of the motion only when its last step finishes', () => {
    const onMotionEnd = jest.fn();
    const { container } = render(
      <CheckGlyph isOn tone="accent" motion="draw" onMotionEnd={onMotionEnd} />,
    );
    const glyph = container.firstElementChild!;

    endAnimation(glyph, 'check-ring-draw');
    expect(onMotionEnd).not.toHaveBeenCalled();

    endAnimation(glyph, 'check-tick');
    expect(onMotionEnd).toHaveBeenCalledTimes(1);
  });

  it('settles after the reduced motion fade, which has no tick to draw', () => {
    const onMotionEnd = jest.fn();
    const { container } = render(
      <CheckGlyph isOn tone="accent" motion="draw" onMotionEnd={onMotionEnd} />,
    );

    endAnimation(container.firstElementChild!, 'fade-in');
    expect(onMotionEnd).toHaveBeenCalledTimes(1);
  });
});

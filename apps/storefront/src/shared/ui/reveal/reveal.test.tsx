import type { ReactElement } from 'react';
import { render } from '@testing-library/react';
import { AppearingReveal, Reveal } from './reveal';

const animate = jest.fn((_keyframes: Keyframe[]) => ({ pause: jest.fn(), play: jest.fn() }));

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
});

afterEach(() => animate.mockClear());

function firstOpacityOf(content: ReactElement): unknown {
  render(content);
  return animate.mock.calls[0]?.[0][0]?.opacity;
}

describe('Reveal', () => {
  it('shows content at once when it takes the place of a skeleton, so the screen is never empty', () => {
    expect(firstOpacityOf(<Reveal>content</Reveal>)).toBeGreaterThan(0);
  });

  it('starts from nothing when there was nothing in that place', () => {
    expect(firstOpacityOf(<AppearingReveal>content</AppearingReveal>)).toBe(0);
  });
});

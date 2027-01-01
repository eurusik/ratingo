import { useEffect, useState } from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MOVING_BLOCK } from '@/pages/media-details/model/refresh/moving-block';
import { MovingBlocks, useExpectShift } from './moving-blocks';

let mockIsArriving = false;
jest.mock('./page-refresh', () => ({ useIsRefreshArriving: () => mockIsArriving }));

const animate = jest.fn();
const tops: Record<string, number> = {};
let height = 500;
const observed: Element[] = [];
let resize: () => void = () => {};
let rerender: () => void = () => {};

function Page({ blocks }: { blocks: string[] }) {
  const [, setTurn] = useState(0);
  useEffect(() => {
    rerender = () => setTurn((turn) => turn + 1);
  }, []);
  return (
    <MovingBlocks className="flex">
      {blocks.map((id) => (
        <section key={id} {...MOVING_BLOCK} data-testid={id} />
      ))}
    </MovingBlocks>
  );
}

function Announcer() {
  return (
    <button type="button" onClick={useExpectShift()}>
      Змінити
    </button>
  );
}

function setScroll(top: number) {
  Object.defineProperty(window, 'scrollY', { value: top, configurable: true });
}

function arrive(newTops: Record<string, number>) {
  mockIsArriving = true;
  Object.assign(tops, newTops);
  act(() => rerender());
  act(() => resize());
}

describe('MovingBlocks', () => {
  beforeAll(() => {
    Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
    Object.defineProperty(HTMLElement.prototype, 'offsetTop', {
      get() {
        return tops[(this as HTMLElement).dataset.testid ?? ''] ?? 0;
      },
      configurable: true,
    });
    Object.defineProperty(HTMLElement.prototype, 'offsetHeight', {
      get: () => height,
      configurable: true,
    });
    window.ResizeObserver = class {
      constructor(callback: () => void) {
        resize = callback;
      }
      observe(element: Element) {
        observed.push(element);
      }
      unobserve() {}
      disconnect() {}
    } as unknown as typeof ResizeObserver;
  });

  beforeEach(() => {
    animate.mockClear();
    observed.length = 0;
    mockIsArriving = false;
    setScroll(0);
    height = 500;
    Object.assign(tops, { about: 100, cast: 300 });
  });

  it('slides only the blocks that the refreshed data pushed', () => {
    render(<Page blocks={['about', 'cast']} />);
    act(() => resize());

    arrive({ cast: 344 });

    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(screen.getByTestId('cast'));
    expect(animate.mock.calls[0][0]).toEqual([
      { transform: 'translateY(-44px)' },
      { transform: 'none' },
    ]);
  });

  it('watches every column, because a short one can grow without the page growing', () => {
    render(<Page blocks={['about', 'cast']} />);

    expect(observed).toEqual(
      expect.arrayContaining([screen.getByTestId('about'), screen.getByTestId('cast')]),
    );
  });

  it('fades in a block that came with the refresh', () => {
    const { rerender: show } = render(<Page blocks={['about']} />);
    act(() => resize());

    mockIsArriving = true;
    show(<Page blocks={['about', 'cast']} />);
    act(() => resize());

    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.calls[0][0]).toEqual([{ opacity: 0 }, { opacity: 1 }]);
  });

  it('leaves the page alone when it grows without a refresh', () => {
    render(<Page blocks={['about', 'cast']} />);
    act(() => resize());

    tops.cast = 344;
    act(() => resize());

    expect(animate).not.toHaveBeenCalled();
  });

  it('slides the blocks once when a part of the page announced its own change', () => {
    render(
      <MovingBlocks className="">
        <Announcer />
        <div {...MOVING_BLOCK} data-testid="cast" />
      </MovingBlocks>,
    );
    act(() => resize());

    fireEvent.click(screen.getByRole('button'));
    tops.cast = 344;
    act(() => resize());
    tops.cast = 388;
    act(() => resize());

    expect(animate).toHaveBeenCalledTimes(1);
    expect(animate.mock.contexts[0]).toBe(screen.getByTestId('cast'));
  });

  it('does not move what the browser already kept in place', () => {
    render(<Page blocks={['about', 'cast']} />);
    act(() => resize());

    height = 544;
    setScroll(44);
    act(() => void window.dispatchEvent(new Event('scroll')));
    arrive({ about: 144, cast: 344 });

    expect(animate).not.toHaveBeenCalled();
  });
});

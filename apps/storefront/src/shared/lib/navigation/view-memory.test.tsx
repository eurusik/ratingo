import { Activity } from 'react';
import { act, render, screen } from '@testing-library/react';
import {
  finishReturning,
  markReturningHere,
  useForgetOnNewVisit,
  useRememberedState,
} from './view-memory';

function Counter() {
  const [count, setCount] = useRememberedState('count', 0);
  return (
    <button type="button" onClick={() => setCount(count + 1)}>
      {count}
    </button>
  );
}

function clickTimes(times: number) {
  for (let index = 0; index < times; index += 1) {
    act(() => screen.getByRole('button').click());
  }
}

describe('useRememberedState', () => {
  afterEach(finishReturning);

  it('brings the state back when the page is returned to through history', () => {
    const first = render(<Counter />);
    clickTimes(3);
    first.unmount();

    markReturningHere();
    render(<Counter />);

    expect(screen.getByRole('button')).toHaveTextContent('3');
  });

  it('starts fresh when the page is opened again by a link', () => {
    const first = render(<Counter />);
    clickTimes(2);
    first.unmount();

    const second = render(<Counter />);
    expect(screen.getByRole('button')).toHaveTextContent('0');
    second.unmount();

    markReturningHere();
    render(<Counter />);
    expect(screen.getByRole('button')).toHaveTextContent('0');
  });
});

describe('useForgetOnNewVisit', () => {
  function Page({ forget }: { forget: () => void }) {
    useForgetOnNewVisit(forget);
    return null;
  }
  const page = (mode: 'visible' | 'hidden', forget: () => void) => (
    <Activity mode={mode}>
      <Page forget={forget} />
    </Activity>
  );

  afterEach(finishReturning);

  it('forgets when a kept page is opened again by a link', () => {
    const forget = jest.fn();
    const { rerender } = render(page('visible', forget));
    rerender(page('hidden', forget));
    forget.mockClear();

    rerender(page('visible', forget));

    expect(forget).toHaveBeenCalledTimes(1);
  });

  it('remembers when a kept page is returned to through history', () => {
    const forget = jest.fn();
    const { rerender } = render(page('visible', forget));
    rerender(page('hidden', forget));
    forget.mockClear();

    markReturningHere();
    rerender(page('visible', forget));

    expect(forget).not.toHaveBeenCalled();
  });
});

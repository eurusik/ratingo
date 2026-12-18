import { render } from '@testing-library/react';
import { markAppHydrated, useContentReveal } from './content-reveal';

function Probe() {
  const ref = useContentReveal<HTMLDivElement>();
  return <div ref={ref} data-testid="probe" />;
}

const animate = jest.fn();

beforeAll(() => {
  Object.defineProperty(HTMLElement.prototype, 'animate', { value: animate, configurable: true });
});

afterEach(() => {
  animate.mockClear();
  document.documentElement.removeAttribute('data-nav-transition');
});

describe('useContentReveal', () => {
  it('leaves content rendered during hydration as it is', () => {
    render(<Probe />);

    expect(animate).not.toHaveBeenCalled();
  });

  it('fades content in when it replaces a placeholder after the app is running', () => {
    markAppHydrated();
    render(<Probe />);

    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('does not fade content that arrives while the screen slides', () => {
    markAppHydrated();
    document.documentElement.setAttribute('data-nav-transition', 'nav-forward');
    render(<Probe />);

    expect(animate).not.toHaveBeenCalled();
  });
});

describe('useContentReveal when the content is a placeholder', () => {
  function PlaceholderProbe() {
    const ref = useContentReveal<HTMLDivElement>(false);
    return <div ref={ref} />;
  }

  it('does not fade a placeholder in', () => {
    markAppHydrated();
    render(<PlaceholderProbe />);

    expect(animate).not.toHaveBeenCalled();
  });
});

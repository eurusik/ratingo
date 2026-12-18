import { render } from '@testing-library/react';
import { useContentReveal } from './content-reveal';

function Probe({ isEnabled = true }: { isEnabled?: boolean }) {
  const ref = useContentReveal<HTMLDivElement>(isEnabled);
  return <div ref={ref} />;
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
  it('fades content in when it mounts on the client', () => {
    render(<Probe />);

    expect(animate).toHaveBeenCalledTimes(1);
  });

  it('leaves server-rendered content as it is when it hydrates', () => {
    const container = document.createElement('div');
    container.innerHTML = '<div></div>';
    document.body.appendChild(container);

    const { unmount } = render(<Probe />, { container, hydrate: true });

    expect(animate).not.toHaveBeenCalled();
    unmount();
    container.remove();
  });

  it('does not fade content that arrives while the screen slides', () => {
    document.documentElement.setAttribute('data-nav-transition', 'nav-forward');
    render(<Probe />);

    expect(animate).not.toHaveBeenCalled();
  });

  it('does not fade a placeholder in', () => {
    render(<Probe isEnabled={false} />);

    expect(animate).not.toHaveBeenCalled();
  });
});

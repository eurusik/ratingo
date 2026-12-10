import { fireEvent, render } from '@testing-library/react';
import { MiniPosterFan } from './mini-poster-fan';

const DUNE = { key: 'movie:dyuna', src: 'https://image.tmdb.org/t/p/w92/dune.jpg' };
const ARRIVAL = { key: 'movie:prybuttia', src: 'https://image.tmdb.org/t/p/w92/arrival.jpg' };

function posterStyles(container: HTMLElement) {
  return [...container.querySelectorAll('img')].map((image) => ({
    rest: image.style.getPropertyValue('--fan-rest'),
    open: image.style.getPropertyValue('--fan-open'),
    delay: image.style.animationDelay,
  }));
}

describe('MiniPosterFan', () => {
  it('tilts one poster away from the face, hidden from screen readers', () => {
    const { container } = render(
      <MiniPosterFan posters={[DUNE]} size="card" isEntering={false} enterDelayMs={0} />,
    );

    expect(container.firstElementChild).toHaveAttribute('aria-hidden', 'true');
    expect(posterStyles(container)).toEqual([{ rest: '6deg', open: '9deg', delay: '0ms' }]);
  });

  it('fans two posters with the back one later', () => {
    const { container } = render(
      <MiniPosterFan posters={[DUNE, ARRIVAL]} size="card" isEntering enterDelayMs={80} />,
    );

    expect(posterStyles(container)).toEqual([
      { rest: '4deg', open: '7deg', delay: '140ms' },
      { rest: '-6deg', open: '-9deg', delay: '80ms' },
    ]);
  });

  it('is quieter in a row', () => {
    const { container } = render(
      <MiniPosterFan posters={[DUNE, ARRIVAL]} size="row" isEntering={false} enterDelayMs={0} />,
    );

    expect(posterStyles(container).map(({ rest }) => rest)).toEqual(['2deg', '-3deg']);
  });

  it('slides in only while entering and never for reduced motion', () => {
    const entering = render(
      <MiniPosterFan posters={[DUNE]} size="card" isEntering enterDelayMs={0} />,
    );
    const settled = render(
      <MiniPosterFan posters={[DUNE]} size="card" isEntering={false} enterDelayMs={0} />,
    );

    expect(entering.container.querySelector('img')).toHaveClass(
      'animate-poster-slide-in',
      'motion-reduce:animate-none',
    );
    expect(settled.container.querySelector('img')).not.toHaveClass('animate-poster-slide-in');
  });

  it('drops a poster that fails to load and falls back to one tilted poster', () => {
    const { container } = render(
      <MiniPosterFan posters={[DUNE, ARRIVAL]} size="card" isEntering={false} enterDelayMs={0} />,
    );

    const [, front] = container.querySelectorAll('img');
    fireEvent.error(front);

    expect(posterStyles(container)).toEqual([{ rest: '6deg', open: '9deg', delay: '0ms' }]);
  });
});

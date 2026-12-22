import { INTRO_MS, introFrameAt } from './launch-intro-timeline';

const POSTERS = 6;
const FRAME_MS = 1000 / 60;

function everyFrame() {
  return Array.from({ length: Math.ceil(INTRO_MS / FRAME_MS) + 1 }, (_, index) => {
    const elapsed = index * FRAME_MS;
    return { elapsed, ...introFrameAt(elapsed, POSTERS) };
  });
}

describe('introFrameAt', () => {
  it('starts on the plain logo the splash already shows', () => {
    expect(introFrameAt(0, POSTERS)).toEqual({ zoom: 0, postersOpacity: 0, page: 0, flood: 0 });
  });

  it('ends on the plain logo with the posters fully flooded', () => {
    expect(introFrameAt(INTRO_MS, POSTERS)).toEqual({
      zoom: 0,
      postersOpacity: 1,
      page: POSTERS - 1,
      flood: 1,
    });
  });

  it('holds the first poster still long enough to recognise it', () => {
    const still = everyFrame().filter(
      ({ page, postersOpacity }) => page === 0 && postersOpacity === 1,
    );

    expect(still.length * FRAME_MS).toBeGreaterThanOrEqual(500);
  });

  it('only turns pages forward', () => {
    const pages = everyFrame().map(({ page }) => page);

    expect(pages).toEqual([...pages].sort((a, b) => a - b));
  });

  it('never flashes more than three times in any second', () => {
    const frames = everyFrame();
    const pagesPerSecond = frames.map(
      ({ elapsed, page }) => introFrameAt(elapsed + 1000, POSTERS).page - page,
    );

    expect(Math.max(...pagesPerSecond) / 2).toBeLessThanOrEqual(3);
  });
});

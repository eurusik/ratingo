import { act, renderHook } from '@testing-library/react';
import { useSlideScroll } from './use-slide-scroll';

const SLIDE_WIDTH = 400;

function mount() {
  const scroller = document.createElement('ul');
  scroller.getBoundingClientRect = () => ({ width: SLIDE_WIDTH }) as DOMRect;
  scroller.scrollTo = jest.fn();
  const onIndexChange = jest.fn();
  const { result } = renderHook(() =>
    useSlideScroll({ scrollerRef: { current: scroller }, index: 1, count: 6, onIndexChange }),
  );
  const scrollToSlide = (slide: number) =>
    act(() => {
      scroller.scrollLeft = slide * SLIDE_WIDTH;
      scroller.dispatchEvent(new Event('scroll'));
    });
  const expectLastTarget = (slide: number) =>
    expect(scroller.scrollTo).toHaveBeenLastCalledWith({
      left: slide * SLIDE_WIDTH,
      behavior: 'smooth',
    });
  return { scroller, goBy: result.current.goBy, scrollToSlide, expectLastTarget, onIndexChange };
}

describe('useSlideScroll', () => {
  beforeEach(() => {
    jest.spyOn(window, 'matchMedia').mockReturnValue({ matches: false } as MediaQueryList);
  });

  afterEach(() => jest.restoreAllMocks());

  it('adds up quick steps while the list is still moving', () => {
    const { goBy, expectLastTarget } = mount();
    goBy(1);
    goBy(1);
    expectLastTarget(3);
  });

  it.each(['pointerdown', 'wheel'])('counts from the shown slide after a %s took over', (type) => {
    const { scroller, goBy, scrollToSlide, expectLastTarget } = mount();
    goBy(1);
    goBy(1);
    scroller.dispatchEvent(new Event(type));
    scrollToSlide(0);
    goBy(1);
    expectLastTarget(1);
  });

  it('reports the slide that a person scrolled to', () => {
    const { scrollToSlide, onIndexChange } = mount();
    scrollToSlide(2);
    expect(onIndexChange).toHaveBeenCalledWith(2);
  });
});

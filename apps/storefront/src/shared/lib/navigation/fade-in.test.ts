import { fadeInOncePainted } from './fade-in';

describe('fadeInOncePainted', () => {
  it('holds the fade until the content has been painted, so a slow first frame does not eat it', async () => {
    jest.useFakeTimers();
    const animation = { pause: jest.fn(), play: jest.fn() };
    const element = document.createElement('div');
    element.animate = jest.fn().mockReturnValue(animation);

    fadeInOncePainted(element, { duration: 180 });
    expect(element.animate).toHaveBeenCalledWith(
      [{ opacity: 0.4 }, { opacity: 1 }],
      expect.objectContaining({ duration: 180 }),
    );
    expect(animation.pause).toHaveBeenCalledTimes(1);
    expect(animation.play).not.toHaveBeenCalled();

    await jest.advanceTimersByTimeAsync(50);
    expect(animation.play).toHaveBeenCalledTimes(1);
    jest.useRealTimers();
  });
});

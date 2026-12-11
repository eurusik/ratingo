export function afterNextPaint(): Promise<void> {
  return new Promise((resolve) =>
    requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
  );
}

const NAV_TRANSITION_ATTRIBUTE = 'data-nav-transition';

export function onNavigationTransitionEnd(callback: () => void): () => void {
  let frame = 0;
  const check = () => {
    if (document.documentElement.hasAttribute(NAV_TRANSITION_ATTRIBUTE)) {
      frame = requestAnimationFrame(check);
    } else {
      callback();
    }
  };
  frame = requestAnimationFrame(check);
  return () => cancelAnimationFrame(frame);
}

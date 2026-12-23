const HEAD_START = '200px';

export function whenInSight(element: Element, signal: AbortSignal, onSight: () => void) {
  const observer = new IntersectionObserver(
    (entries) => {
      if (!entries.some((entry) => entry.isIntersecting)) return;
      observer.disconnect();
      onSight();
    },
    { rootMargin: HEAD_START },
  );
  observer.observe(element);
  signal.addEventListener('abort', () => observer.disconnect(), { once: true });
}

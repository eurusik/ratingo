const SCREEN_EDGE_PX = 30;
const PASSIVE_CAPTURE = { capture: true, passive: true } as const;

interface SwipeStart {
  x: number;
  y: number;
}

function findSwipeStart({ touches }: TouchEvent): SwipeStart | null {
  const [touch] = touches;
  if (!touch || touches.length > 1) return null;
  const { clientX: x, clientY: y } = touch;
  return x < SCREEN_EDGE_PX || x > window.innerWidth - SCREEN_EDGE_PX ? { x, y } : null;
}

export function leaveEdgeSwipesToSystem(): () => void {
  let start: SwipeStart | null = null;
  let isSideways = false;

  const onTouchStart = (event: TouchEvent) => {
    start = findSwipeStart(event);
    isSideways = false;
  };

  const onTouchMove = (event: TouchEvent) => {
    const touch = event.touches[0];
    if (!start || !touch) return;
    const across = Math.abs(touch.clientX - start.x);
    const along = Math.abs(touch.clientY - start.y);
    const hasMoved = across + along > 0;
    isSideways ||= across > along;
    if (hasMoved && !isSideways) start = null;
    else event.stopImmediatePropagation();
  };

  window.addEventListener('touchstart', onTouchStart, PASSIVE_CAPTURE);
  window.addEventListener('touchmove', onTouchMove, PASSIVE_CAPTURE);
  return () => {
    window.removeEventListener('touchstart', onTouchStart, PASSIVE_CAPTURE);
    window.removeEventListener('touchmove', onTouchMove, PASSIVE_CAPTURE);
  };
}

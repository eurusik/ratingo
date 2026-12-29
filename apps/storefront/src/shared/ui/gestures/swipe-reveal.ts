import { animateSpring } from '@ratingo/ui/motion';
import { prefersReducedMotion } from '@/shared/lib';

const AXIS_LOCK_SLOP_PX = 8;
const FLICK_VELOCITY_PX_PER_MS = 0.3;
const OVERSHOOT_RESISTANCE = 0.25;
const DRAGGING_ATTRIBUTE = 'data-dragging';
const OPEN_ATTRIBUTE = 'data-open';
const PEEKING_ATTRIBUTE = 'data-peeking';
const PEEK_MAX_DISTANCE_PX = 160;
const PEEK_HOLD_MS = 700;

let closeOpenReveal: (() => void) | null = null;

interface SwipeRevealParts {
  row: HTMLElement;
  content: HTMLElement;
  actions: HTMLElement;
  onOpenedBySwipe?: () => void;
}

export interface SwipeReveal {
  canPeek: () => boolean;
  peek: () => void;
  detach: () => void;
}

type DragState =
  | { kind: 'idle' }
  | { kind: 'pending'; pointerId: number; startX: number; startY: number }
  | {
      kind: 'dragging';
      pointerId: number;
      startX: number;
      startOffset: number;
      lastX: number;
      lastTime: number;
      velocity: number;
    };

function canStartSwipe(event: PointerEvent): boolean {
  return event.pointerType !== 'mouse' && event.isPrimary && event.button === 0;
}

function isPressReleased(event: PointerEvent): boolean {
  return event.buttons === 0;
}

function resist(offset: number, revealWidth: number): number {
  if (offset > 0) return offset * OVERSHOOT_RESISTANCE;
  if (offset < -revealWidth) return -revealWidth + (offset + revealWidth) * OVERSHOOT_RESISTANCE;
  return offset;
}

export function attachSwipeReveal({
  row,
  content,
  actions,
  onOpenedBySwipe,
}: SwipeRevealParts): SwipeReveal {
  let offset = 0;
  let drag: DragState = { kind: 'idle' };
  let cancelSpring: (() => void) | null = null;
  let peekReturnTimer: ReturnType<typeof setTimeout> | undefined;
  let suppressNextClick = false;
  let isPressDuringPeek = false;

  const revealWidth = () => actions.offsetWidth;
  const isOpen = () => offset < 0;

  const render = (value: number) => {
    offset = value;
    content.style.transform = value === 0 ? '' : `translate3d(${value}px, 0, 0)`;
  };

  const onOutsidePointerDown = (event: PointerEvent) => {
    if (event.target instanceof Node && row.contains(event.target)) return;
    settle(0, 0);
  };

  const close = () => settle(0, 0);

  function markOpen(open: boolean) {
    row.toggleAttribute(OPEN_ATTRIBUTE, open);
    if (open) {
      if (closeOpenReveal !== close) closeOpenReveal?.();
      closeOpenReveal = close;
      document.addEventListener('pointerdown', onOutsidePointerDown, true);
      return;
    }
    if (closeOpenReveal === close) closeOpenReveal = null;
    document.removeEventListener('pointerdown', onOutsidePointerDown, true);
  }

  function stopMotion() {
    cancelSpring?.();
    cancelSpring = null;
    clearTimeout(peekReturnTimer);
  }

  function putBackAtOnce() {
    stopMotion();
    row.removeAttribute(PEEKING_ATTRIBUTE);
    row.removeAttribute(DRAGGING_ATTRIBUTE);
    markOpen(false);
    render(0);
  }

  function settle(target: number, velocity: number) {
    stopMotion();
    row.removeAttribute(PEEKING_ATTRIBUTE);
    markOpen(target < 0);
    if (prefersReducedMotion()) {
      render(target);
      return;
    }
    cancelSpring = animateSpring(offset, target, velocity, render, () => {
      cancelSpring = null;
    });
  }

  const onPointerDown = (event: PointerEvent) => {
    suppressNextClick = false;
    isPressDuringPeek = row.hasAttribute(PEEKING_ATTRIBUTE);
    if (!canStartSwipe(event) || revealWidth() === 0) return;
    stopMotion();
    drag = {
      kind: 'pending',
      pointerId: event.pointerId,
      startX: event.clientX,
      startY: event.clientY,
    };
  };

  const startDragging = (event: PointerEvent, startX: number) => {
    drag = {
      kind: 'dragging',
      pointerId: event.pointerId,
      startX,
      startOffset: offset,
      lastX: event.clientX,
      lastTime: event.timeStamp,
      velocity: 0,
    };
    content.setPointerCapture?.(event.pointerId);
    row.setAttribute(DRAGGING_ATTRIBUTE, '');
  };

  const onPointerMove = (event: PointerEvent) => {
    if (drag.kind === 'idle' || event.pointerId !== drag.pointerId) return;
    if (isPressReleased(event)) {
      finishDrag(event);
      return;
    }
    if (drag.kind === 'pending') {
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (Math.max(Math.abs(dx), Math.abs(dy)) < AXIS_LOCK_SLOP_PX) return;
      if (Math.abs(dy) > Math.abs(dx)) {
        drag = { kind: 'idle' };
        return;
      }
      startDragging(event, drag.startX);
      return;
    }
    const elapsed = Math.max(event.timeStamp - drag.lastTime, 1);
    drag.velocity = (event.clientX - drag.lastX) / elapsed;
    drag.lastX = event.clientX;
    drag.lastTime = event.timeStamp;
    render(resist(drag.startOffset + event.clientX - drag.startX, revealWidth()));
  };

  const settleIfBetweenRests = () => {
    if (row.hasAttribute(PEEKING_ATTRIBUTE)) {
      settle(0, 0);
      return;
    }
    const width = revealWidth();
    if (cancelSpring || offset === 0 || offset === -width) return;
    settle(offset < -width / 2 ? -width : 0, 0);
  };

  const finishDrag = (event: PointerEvent) => {
    if (drag.kind !== 'dragging' || event.pointerId !== drag.pointerId) {
      drag = { kind: 'idle' };
      settleIfBetweenRests();
      return;
    }
    const { velocity } = drag;
    drag = { kind: 'idle' };
    row.removeAttribute(DRAGGING_ATTRIBUTE);
    suppressNextClick = true;
    const width = revealWidth();
    const opens =
      velocity < -FLICK_VELOCITY_PX_PER_MS ||
      (velocity <= FLICK_VELOCITY_PX_PER_MS && offset < -width / 2);
    settle(opens ? -width : 0, velocity);
    if (opens) onOpenedBySwipe?.();
  };

  const onCaptureLost = (event: PointerEvent) => {
    const isTakenFromChild = event.target !== content;
    if (!isTakenFromChild) finishDrag(event);
  };

  const canPeek = () =>
    drag.kind === 'idle' && offset === 0 && revealWidth() > 0 && !prefersReducedMotion();

  const peek = () => {
    if (!canPeek()) return;
    row.setAttribute(PEEKING_ATTRIBUTE, '');
    const target = -Math.min(revealWidth(), PEEK_MAX_DISTANCE_PX);
    cancelSpring = animateSpring(0, target, 0, render, () => {
      cancelSpring = null;
      peekReturnTimer = setTimeout(() => settle(0, 0), PEEK_HOLD_MS);
    });
  };

  const onContentClick = (event: MouseEvent) => {
    const closesOpenRow = !suppressNextClick && !isPressDuringPeek && isOpen();
    if (!suppressNextClick && !closesOpenRow) {
      if (isPressDuringPeek) putBackAtOnce();
      return;
    }
    suppressNextClick = false;
    event.preventDefault();
    event.stopPropagation();
    if (closesOpenRow) close();
  };

  const onActionsFocus = () => {
    if (!isOpen()) settle(-revealWidth(), 0);
  };

  const onRowFocusOut = (event: FocusEvent) => {
    if (event.relatedTarget instanceof Node && row.contains(event.relatedTarget)) return;
    if (isOpen()) close();
  };

  const onEscape = (event: KeyboardEvent) => {
    if (event.key === 'Escape' && isOpen()) close();
  };

  content.addEventListener('pointerdown', onPointerDown);
  content.addEventListener('pointermove', onPointerMove);
  content.addEventListener('pointerup', finishDrag);
  content.addEventListener('pointercancel', finishDrag);
  content.addEventListener('lostpointercapture', onCaptureLost);
  content.addEventListener('click', onContentClick, true);
  actions.addEventListener('click', close);
  actions.addEventListener('focusin', onActionsFocus);
  row.addEventListener('focusout', onRowFocusOut);
  row.addEventListener('keydown', onEscape);

  const detach = () => {
    putBackAtOnce();
    content.removeEventListener('pointerdown', onPointerDown);
    content.removeEventListener('pointermove', onPointerMove);
    content.removeEventListener('pointerup', finishDrag);
    content.removeEventListener('pointercancel', finishDrag);
    content.removeEventListener('lostpointercapture', onCaptureLost);
    content.removeEventListener('click', onContentClick, true);
    actions.removeEventListener('click', close);
    actions.removeEventListener('focusin', onActionsFocus);
    row.removeEventListener('focusout', onRowFocusOut);
    row.removeEventListener('keydown', onEscape);
  };

  return { canPeek, peek, detach };
}

const LONG_PRESS_MS = 500;
const MOVE_SLOP_PX = 8;
const OWN_PRESS_TARGET = 'button, [role="button"], input, select, textarea';

function startsOnOwnControl(target: HTMLElement, event: PointerEvent): boolean {
  const control = event.target instanceof Element ? event.target.closest(OWN_PRESS_TARGET) : null;
  return control !== null && control !== target && target.contains(control);
}

function clearSelectionInside(target: HTMLElement) {
  const selection = window.getSelection();
  if (selection?.anchorNode && target.contains(selection.anchorNode)) selection.removeAllRanges();
}

interface LongPressOptions {
  onPressChange?: (isPressing: boolean) => void;
}

export function attachLongPress(
  target: HTMLElement,
  onLongPress: () => void,
  { onPressChange }: LongPressOptions = {},
): () => void {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let start = { x: 0, y: 0 };
  let hasFired = false;

  const cancel = () => {
    if (timer !== undefined) onPressChange?.(false);
    clearTimeout(timer);
    timer = undefined;
  };

  const onPointerDown = (event: PointerEvent) => {
    hasFired = false;
    cancel();
    if (event.pointerType === 'mouse' || !event.isPrimary) return;
    if (startsOnOwnControl(target, event)) return;
    start = { x: event.clientX, y: event.clientY };
    onPressChange?.(true);
    timer = setTimeout(() => {
      timer = undefined;
      hasFired = true;
      onPressChange?.(false);
      clearSelectionInside(target);
      onLongPress();
    }, LONG_PRESS_MS);
  };

  const onPointerMove = (event: PointerEvent) => {
    if (timer === undefined) return;
    const distance = Math.hypot(event.clientX - start.x, event.clientY - start.y);
    if (distance > MOVE_SLOP_PX) cancel();
  };

  const onClick = (event: MouseEvent) => {
    if (!hasFired) return;
    hasFired = false;
    if (event.detail === 0) return;
    event.preventDefault();
    event.stopPropagation();
  };

  const onContextMenu = (event: MouseEvent) => {
    if (hasFired || timer !== undefined) event.preventDefault();
  };

  target.addEventListener('pointerdown', onPointerDown);
  target.addEventListener('pointermove', onPointerMove);
  target.addEventListener('pointerup', cancel);
  target.addEventListener('pointercancel', cancel);
  target.addEventListener('click', onClick, true);
  target.addEventListener('contextmenu', onContextMenu);

  return () => {
    cancel();
    target.removeEventListener('pointerdown', onPointerDown);
    target.removeEventListener('pointermove', onPointerMove);
    target.removeEventListener('pointerup', cancel);
    target.removeEventListener('pointercancel', cancel);
    target.removeEventListener('click', onClick, true);
    target.removeEventListener('contextmenu', onContextMenu);
  };
}

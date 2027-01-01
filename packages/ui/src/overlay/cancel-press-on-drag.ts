const TAP_SLOP_PX = 8;

export interface TouchPress {
  target: EventTarget;
  pointerId: number;
  startY: number;
}

export function touchPressOf(event: PointerEvent): TouchPress | null {
  if (event.pointerType !== 'touch' || !event.isPrimary || !event.target) return null;
  return { target: event.target, pointerId: event.pointerId, startY: event.clientY };
}

export function cancelPress(press: TouchPress) {
  press.target.dispatchEvent(
    new PointerEvent('pointercancel', {
      pointerId: press.pointerId,
      pointerType: 'touch',
      bubbles: true,
    }),
  );
}

export function cancelPressAfterSlop(press: TouchPress | null, clientY: number): TouchPress | null {
  if (!press || Math.abs(clientY - press.startY) < TAP_SLOP_PX) return press;
  cancelPress(press);
  return null;
}

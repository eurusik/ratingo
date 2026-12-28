'use client';

import { useEffect, useRef, useSyncExternalStore, type CSSProperties } from 'react';
import { revealFocusedFieldWithin } from './reveal-focused-field';

function subscribeToVisualViewport(onChange: () => void) {
  const viewport = window.visualViewport;
  if (!viewport) return () => {};
  viewport.addEventListener('resize', onChange);
  viewport.addEventListener('scroll', onChange);
  return () => {
    viewport.removeEventListener('resize', onChange);
    viewport.removeEventListener('scroll', onChange);
  };
}

function readKeyboardHeight(): number {
  const viewport = window.visualViewport;
  if (!viewport || viewport.scale > 1) return 0;
  return Math.max(0, Math.round(window.innerHeight - viewport.height - viewport.offsetTop));
}

function readNoKeyboardOnServer(): number {
  return 0;
}

export function useKeyboardHeight(): number {
  return useSyncExternalStore(
    subscribeToVisualViewport,
    readKeyboardHeight,
    readNoKeyboardOnServer,
  );
}

export function KeyboardInset() {
  const keyboardHeight = useKeyboardHeight();
  const isKeyboardOpen = keyboardHeight > 0;
  const insetRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const dialog = insetRef.current?.closest<HTMLElement>('.sheet__dialog');
    const body = dialog?.querySelector<HTMLElement>('.sheet__body');
    if (!isKeyboardOpen || !body) return;
    const observer = new ResizeObserver(() => revealFocusedFieldWithin(body));
    observer.observe(body);
    return () => observer.disconnect();
  }, [isKeyboardOpen]);

  return (
    <span
      ref={insetRef}
      aria-hidden
      className="keyboard-inset"
      style={{ '--keyboard-height': `${keyboardHeight}px` } as CSSProperties}
    />
  );
}

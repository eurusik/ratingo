'use client';

import { useEffect, useRef, useState, useSyncExternalStore, type CSSProperties } from 'react';
import { revealFocusedFieldWithin } from './reveal-focused-field';

const TYPING_FIELD_SELECTOR = ':read-write';

function isTyping(): boolean {
  return document.activeElement?.matches(TYPING_FIELD_SELECTOR) ?? false;
}

function viewportTopOnPage(viewport: VisualViewport): number {
  return viewport.pageTop - window.scrollY;
}

function measureKeyboardHeight(): number {
  if (typeof window === 'undefined') return 0;
  const viewport = window.visualViewport;
  if (!viewport || viewport.scale > 1 || !isTyping()) return 0;
  return Math.max(
    0,
    Math.round(window.innerHeight - viewport.height - viewportTopOnPage(viewport)),
  );
}

function createKeyboardHeightStore() {
  let height = measureKeyboardHeight();

  return {
    read: () => height,
    subscribe(onChange: () => void) {
      const viewport = window.visualViewport;
      if (!viewport) return () => {};
      const measure = () => {
        height = measureKeyboardHeight();
        onChange();
      };
      const measureWhenTypingStarts = () => {
        if (isTyping()) measure();
      };
      viewport.addEventListener('resize', measure);
      viewport.addEventListener('scroll', measure);
      document.addEventListener('focusin', measureWhenTypingStarts);
      return () => {
        viewport.removeEventListener('resize', measure);
        viewport.removeEventListener('scroll', measure);
        document.removeEventListener('focusin', measureWhenTypingStarts);
      };
    },
  };
}

function readNoKeyboardOnServer(): number {
  return 0;
}

export function useKeyboardHeight(): number {
  const [store] = useState(createKeyboardHeightStore);
  return useSyncExternalStore(store.subscribe, store.read, readNoKeyboardOnServer);
}

export function KeyboardInset() {
  const keyboardHeight = useKeyboardHeight();
  const isKeyboardOpen = keyboardHeight > 0;
  const insetRef = useRef<HTMLSpanElement>(null);

  useEffect(() => {
    const dialog = insetRef.current?.closest<HTMLElement>('.sheet__dialog');
    const body = dialog?.querySelector<HTMLElement>('.sheet__body');
    if (!isKeyboardOpen || !body) return;
    let frame = 0;
    const reveal = () => revealFocusedFieldWithin(body);
    const revealOnNextFrame = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(reveal);
    };
    const observer = new ResizeObserver(reveal);
    observer.observe(body);
    body.addEventListener('focusin', revealOnNextFrame);
    return () => {
      observer.disconnect();
      body.removeEventListener('focusin', revealOnNextFrame);
      cancelAnimationFrame(frame);
    };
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

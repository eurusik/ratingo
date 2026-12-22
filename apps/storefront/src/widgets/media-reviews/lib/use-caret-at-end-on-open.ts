'use client';

import { useLayoutEffect, type RefObject } from 'react';

export function useCaretAtEndOnOpen(
  textRef: RefObject<HTMLTextAreaElement | null>,
  isEnabled: boolean,
): void {
  useLayoutEffect(() => {
    const text = textRef.current;
    if (!isEnabled || !text) return;
    text.setSelectionRange(text.value.length, text.value.length);
  }, [textRef, isEnabled]);
}

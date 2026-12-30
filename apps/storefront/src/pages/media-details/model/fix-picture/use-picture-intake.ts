'use client';

import { useEffect, useEffectEvent, useState } from 'react';

const DRAG_IS_OVER_MS = 500;

interface PictureIntakeOptions {
  isListening: boolean;
  canTake: boolean;
  onFile: (file: File) => void;
  onNothingPasted: () => void;
}

function hasFiles(event: DragEvent): boolean {
  return event.dataTransfer?.types.includes('Files') ?? false;
}

function isTyping({ target }: Event): boolean {
  return target instanceof HTMLElement && target.matches('input, textarea, [contenteditable]');
}

export function usePictureIntake({
  isListening,
  canTake,
  onFile,
  onNothingPasted,
}: PictureIntakeOptions) {
  const [isDragging, setIsDragging] = useState(false);
  const paste = useEffectEvent((event: ClipboardEvent) => {
    if (!canTake) return;
    const files = Array.from(event.clipboardData?.files ?? []);
    const picture = files.find(({ type }) => type.startsWith('image/'));
    if (picture) {
      event.preventDefault();
      onFile(picture);
    } else if (!isTyping(event)) {
      onNothingPasted();
    }
  });
  const drop = useEffectEvent((event: DragEvent) => {
    if (!hasFiles(event)) return;
    event.preventDefault();
    setIsDragging(false);
    const file = event.dataTransfer?.files[0];
    if (file && canTake) onFile(file);
  });

  useEffect(() => {
    if (!isListening) return undefined;
    const controller = new AbortController();
    const { signal } = controller;
    let dragEnd: number | undefined;
    const allowDrop = (event: DragEvent) => {
      if (!hasFiles(event)) return;
      event.preventDefault();
      setIsDragging(true);
      window.clearTimeout(dragEnd);
      dragEnd = window.setTimeout(() => setIsDragging(false), DRAG_IS_OVER_MS);
    };
    document.addEventListener('paste', (event) => paste(event), { signal });
    document.addEventListener('dragover', allowDrop, { signal });
    document.addEventListener('drop', (event) => drop(event), { signal });
    return () => {
      controller.abort();
      window.clearTimeout(dragEnd);
      setIsDragging(false);
    };
  }, [isListening]);

  return { isDragging: isDragging && canTake };
}

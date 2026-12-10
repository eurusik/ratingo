'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import type { MediaType } from '@/shared/api';
import { importUntilReady } from './import-title';

export interface ImportingTitle {
  type: MediaType;
  title: string;
  posterUrl?: string;
}

export interface TitleImport<T extends ImportingTitle = ImportingTitle> {
  title: T;
  hasFailed: boolean;
}

export function useTitleImport<T extends ImportingTitle>() {
  const [titleImport, setTitleImport] = useState<TitleImport<T> | null>(null);
  const activeImport = useRef<AbortController | null>(null);

  useEffect(() => () => activeImport.current?.abort(), []);

  const start = useCallback((title: T, tmdbId: number, onReady: (slug: string) => void) => {
    activeImport.current?.abort();
    const controller = new AbortController();
    activeImport.current = controller;
    setTitleImport({ title, hasFailed: false });

    importUntilReady(title.type, tmdbId, controller.signal)
      .then((slug) => {
        if (controller.signal.aborted) return;
        setTitleImport(null);
        onReady(slug);
      })
      .catch((error: unknown) => {
        if (controller.signal.aborted) return;
        console.error('Title import failed', { type: title.type, tmdbId, error });
        setTitleImport({ title, hasFailed: true });
      });
  }, []);

  const cancel = useCallback(() => {
    activeImport.current?.abort();
    activeImport.current = null;
    setTitleImport(null);
  }, []);

  return { titleImport, start, cancel };
}

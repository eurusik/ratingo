'use client';

import { useState, type ComponentType } from 'react';
import dynamic from 'next/dynamic';

export function preloadable<Props extends object>(load: () => Promise<ComponentType<Props>>) {
  let loaded: ComponentType<Props> | null = null;
  const Deferred = dynamic<Props>(load, { ssr: false });

  function Preloadable(props: Props) {
    const [Loaded] = useState(() => loaded);
    return Loaded ? <Loaded {...props} /> : <Deferred {...props} />;
  }

  const preload = async () => {
    loaded ??= await load();
  };

  return Object.assign(Preloadable, { preload });
}

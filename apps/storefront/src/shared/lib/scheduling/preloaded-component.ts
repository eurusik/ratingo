'use client';

import {
  createElement,
  useEffect,
  useState,
  useSyncExternalStore,
  type ComponentType,
  type ReactNode,
} from 'react';

export type PreloadedComponent<Props extends object> = ComponentType<Props> & {
  preload: () => Promise<ComponentType<Props>>;
};

const nothingOnServer = () => undefined;

export function createPreloadedComponent<Props extends object>(
  load: () => Promise<ComponentType<Props>>,
  placeholder: ReactNode = null,
): PreloadedComponent<Props> {
  let loaded: ComponentType<Props> | undefined;
  let pending: Promise<ComponentType<Props>> | undefined;
  const listeners = new Set<() => void>();

  const preload = () => {
    pending ??= load().then(
      (component) => {
        loaded = component;
        listeners.forEach((notify) => notify());
        return component;
      },
      (error: unknown) => {
        pending = undefined;
        throw error;
      },
    );
    return pending;
  };

  const subscribe = (notify: () => void) => {
    listeners.add(notify);
    return () => {
      listeners.delete(notify);
    };
  };
  const snapshot = () => loaded;

  function Preloaded(props: Props) {
    const component = useSyncExternalStore(subscribe, snapshot, nothingOnServer);
    const [failure, setFailure] = useState<{ error: unknown }>();
    useEffect(() => {
      preload().catch((error: unknown) => setFailure({ error }));
    }, []);
    if (failure) throw failure.error;
    return component ? createElement(component, props) : placeholder;
  }

  return Object.assign(Preloaded, { preload });
}

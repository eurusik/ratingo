import { AsyncLocalStorage } from 'node:async_hooks';

export const runOutsideRender = AsyncLocalStorage.snapshot();

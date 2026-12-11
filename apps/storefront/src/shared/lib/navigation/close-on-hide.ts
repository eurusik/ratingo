'use client';

import { useLayoutEffect, type Dispatch, type SetStateAction } from 'react';

export function useCloseOnHide(setOpen: Dispatch<SetStateAction<boolean>>): void {
  useLayoutEffect(() => () => setOpen(false), [setOpen]);
}

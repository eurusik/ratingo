import type { ReactNode } from 'react';
import { EUROPEAN_FLAGS } from './european-flags';
import { WORLD_FLAGS } from './world-flags';

export const FLAGS: Readonly<Partial<Record<string, ReactNode>>> = {
  ...EUROPEAN_FLAGS,
  ...WORLD_FLAGS,
  zxx: (
    <>
      <path className="fill-default" d="M0 0h20v15H0z" />
      <path className="fill-muted" d="M6 6.7h8v1.6H6z" />
    </>
  ),
  und: (
    <>
      <path className="fill-default" d="M0 0h20v15H0z" />
      <g className="fill-muted">
        <circle cx="6" cy="7.5" r="1.2" />
        <circle cx="10" cy="7.5" r="1.2" />
        <circle cx="14" cy="7.5" r="1.2" />
      </g>
    </>
  ),
  mul: (
    <>
      <path className="fill-default" d="M0 0h20v15H0z" />
      <g className="stroke-muted" fill="none" strokeWidth="1">
        <circle cx="10" cy="7.5" r="4.5" />
        <ellipse cx="10" cy="7.5" rx="1.9" ry="4.5" />
        <path d="M5.5 7.5h9" />
      </g>
    </>
  ),
};

export const EXIT = {
  DONE: 0,
  FAILED: 1,
  MISUSE: 2,
  NOT_INSTALLED: 3,
  NOT_READY: 4,
  INTERRUPTED: 130,
} as const;

export type ExitCode = (typeof EXIT)[keyof typeof EXIT];

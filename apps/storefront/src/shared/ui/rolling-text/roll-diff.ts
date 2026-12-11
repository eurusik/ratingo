const DIGIT_RUNS = /(\d+)/;

export type RollDirection = 'up' | 'down';

export type RollPart =
  | { kind: 'text'; text: string }
  | { kind: 'digit'; now: string; was: string; order: number; slot: 'kept' | 'grow' | 'vanish' };

function digitParts(now: string, was: string, startOrder: number): RollPart[] {
  const width = Math.max(now.length, was.length);
  const padded = { now: now.padStart(width, ' '), was: was.padStart(width, ' ') };
  const parts: RollPart[] = [];
  let order = startOrder;
  for (let index = 0; index < width; index += 1) {
    const nowChar = padded.now[index]!;
    const wasChar = padded.was[index]!;
    if (nowChar === wasChar) {
      parts.push({ kind: 'text', text: nowChar });
      continue;
    }
    const slot = wasChar === ' ' ? 'grow' : nowChar === ' ' ? 'vanish' : 'kept';
    parts.push({ kind: 'digit', now: nowChar.trim(), was: wasChar.trim(), order, slot });
    order += 1;
  }
  return parts;
}

export function rollDiff(now: string, was: string): RollPart[] | null {
  const nowRuns = now.split(DIGIT_RUNS);
  const wasRuns = was.split(DIGIT_RUNS);
  if (nowRuns.length !== wasRuns.length) return null;

  const parts: RollPart[] = [];
  let order = 0;
  for (let index = 0; index < nowRuns.length; index += 1) {
    const nowRun = nowRuns[index]!;
    const wasRun = wasRuns[index]!;
    const isDigitRun = index % 2 === 1;
    if (!isDigitRun) {
      if (nowRun !== wasRun) return null;
      if (nowRun) parts.push({ kind: 'text', text: nowRun });
      continue;
    }
    const digits = digitParts(nowRun, wasRun, order);
    order += digits.filter((part) => part.kind === 'digit').length;
    parts.push(...digits);
  }
  return parts;
}

export function rollingDigitCount(parts: readonly RollPart[]): number {
  return parts.filter((part) => part.kind === 'digit').length;
}

import { RevisionOrigin, type RevisionOriginType } from '../constants/override.constants';

export interface RevisionLink {
  seq: number;
  origin: RevisionOriginType;
  restoresBeforeSeq: number | null;
}

export interface Rewind {
  cancelledSeqs: number[];
  returnedSeqs: number[];
}

type Seqs = ReadonlySet<number>;

interface Replay {
  inEffect: Seqs;
  inEffectBefore: ReadonlyMap<number, Seqs>;
}

export const VALUE_CHANGE_ORIGINS: readonly RevisionOriginType[] = [
  RevisionOrigin.DIRECT,
  RevisionOrigin.REVERT,
];

export function isValueChange({ origin }: Pick<RevisionLink, 'origin'>): boolean {
  return VALUE_CHANGE_ORIGINS.includes(origin);
}

export function planRewind(history: readonly RevisionLink[], seq: number): Rewind | null {
  const { inEffect, inEffectBefore } = replay(history);
  const target = inEffectBefore.get(seq);
  if (!target || !inEffect.has(seq)) return null;
  return {
    cancelledSeqs: [...inEffect].filter((change) => !target.has(change)),
    returnedSeqs: [...target].filter((change) => !inEffect.has(change)),
  };
}

function replay(history: readonly RevisionLink[]): Replay {
  const inEffectBefore = new Map<number, Seqs>();
  let inEffect: Seqs = new Set();
  const changes = history.filter(isValueChange).sort((a, b) => a.seq - b.seq);
  for (const { seq, restoresBeforeSeq } of changes) {
    inEffectBefore.set(seq, inEffect);
    const kept = restoresBeforeSeq === null ? inEffect : inEffectBefore.get(restoresBeforeSeq);
    inEffect = new Set([...(kept ?? inEffect), seq]);
  }
  return { inEffect, inEffectBefore };
}

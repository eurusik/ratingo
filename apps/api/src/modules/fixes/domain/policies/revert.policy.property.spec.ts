import fc from 'fast-check';

import { FixEntityKind, FixField } from '../constants/fix.constants';
import { OverrideState, RevisionOrigin } from '../constants/override.constants';
import type { StoredOverride } from '../entities/stored-override.entity';

import { planRevert, type RevertibleChange } from './revert.policy';
import { planRewind } from './revision-history.policy';
import { changeValue } from './value-change.policy';

const SOURCE = 'Source text';
const NO_REASON = { code: null, note: null };

const UNTOUCHED: StoredOverride = {
  id: 'row',
  mediaItemId: 'media',
  entityKind: FixEntityKind.MEDIA,
  field: FixField.MEDIA_OVERVIEW,
  address: null,
  anchor: null,
  state: OverrideState.RELEASED,
  value: null,
  sourceValue: null,
  sourceChangedAt: null,
  detachedAt: null,
  detachedReason: null,
  headSeq: 0,
};

interface Site {
  override: StoredOverride;
  text: string | null;
  history: RevertibleChange[];
  shownBefore: Map<number, string | null>;
  inEffect: Set<number>;
}

type Step = { kind: 'write'; text: string } | { kind: 'revert'; pick: number };

const steps = fc.array(
  fc.oneof(
    fc.record({
      kind: fc.constant('write' as const),
      text: fc.string({ minLength: 1, maxLength: 4 }).map((text) => `Наше ${text}`),
    }),
    fc.record({ kind: fc.constant('revert' as const), pick: fc.nat() }),
  ),
  { minLength: 1, maxLength: 14 },
);

function openSite(): Site {
  return {
    override: UNTOUCHED,
    text: SOURCE,
    history: [],
    shownBefore: new Map(),
    inEffect: new Set(),
  };
}

function write(site: Site, text: string): void {
  const change = changeValue(site.override, site.text, {
    value: text,
    origin: RevisionOrigin.DIRECT,
    actorId: 'admin',
    fixId: 'fix',
    reason: null,
    restoresBeforeSeq: null,
  });
  save(site, change, null);
  site.inEffect.add(change.override.headSeq);
}

function revert(site: Site, seq: number): void {
  const { rewind, ...change } = planRevert({
    override: site.override,
    storedText: site.text,
    history: site.history,
    seq,
    expectedHeadSeq: site.override.headSeq,
    actorId: 'admin',
    reason: NO_REASON,
  });
  save(site, change, seq);
  rewind.cancelledSeqs.forEach((cancelled) => site.inEffect.delete(cancelled));
  rewind.returnedSeqs.forEach((returned) => site.inEffect.add(returned));
  site.inEffect.add(change.override.headSeq);
}

function save(
  site: Site,
  { override, text, revision }: ReturnType<typeof changeValue>,
  restoresBeforeSeq: number | null,
): void {
  site.shownBefore.set(override.headSeq, site.text);
  site.history.push({
    seq: revision.seq,
    origin: revision.origin,
    restoresBeforeSeq,
    replacedText: revision.beforeOrigin === 'override' ? revision.valueBefore : null,
  });
  Object.assign(site, { override, text });
}

function play(site: Site, step: Step): void {
  if (step.kind === 'write') return write(site, step.text);
  const revertible = [...site.inEffect];
  if (revertible.length > 0) revert(site, revertible[step.pick % revertible.length]);
}

describe('writing and reverting in any order', () => {
  it('returns exactly what the site showed before the reverted change', () => {
    fc.assert(
      fc.property(steps, fc.nat(), (sequence, pick) => {
        const site = openSite();
        sequence.forEach((step) => play(site, step));
        const revertible = [...site.inEffect];
        fc.pre(revertible.length > 0);
        const seq = revertible[pick % revertible.length];
        const expected = site.shownBefore.get(seq);

        revert(site, seq);

        expect(site.text).toBe(expected);
        expect(site.override.sourceValue).toBe(SOURCE);
        expect(site.override.state).toBe(
          expected === SOURCE ? OverrideState.RELEASED : OverrideState.ACTIVE,
        );
      }),
    );
  });

  it('lets each revert be reverted at once', () => {
    fc.assert(
      fc.property(steps, fc.nat(), (sequence, pick) => {
        const site = openSite();
        sequence.forEach((step) => play(site, step));
        const revertible = [...site.inEffect];
        fc.pre(revertible.length > 0);
        const { text } = site;

        revert(site, revertible[pick % revertible.length]);
        revert(site, site.override.headSeq);

        expect(site.text).toBe(text);
        revertible.forEach((seq) => expect(planRewind(site.history, seq)).not.toBeNull());
      }),
    );
  });
});

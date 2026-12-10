import fc from 'fast-check';
import type { CreditGroup, NotifyGroups } from '@/shared/api';
import { isLastNotified, isNotified, withGroupNotified } from './notify-groups';

const ALL: CreditGroup[] = ['directing', 'writing', 'acting', 'creator'];

const availableArbitrary = fc.subarray(ALL, { minLength: 1 });
const notifyArbitrary = (available: CreditGroup[]) =>
  fc.oneof(
    fc.constant<NotifyGroups>(null),
    fc.subarray(available, { minLength: 1 }).map((groups): NotifyGroups => groups),
  );

describe('isNotified', () => {
  it('counts every role as notified when no roles were picked', () => {
    expect(isNotified(null, 'acting')).toBe(true);
    expect(isNotified(['directing'], 'acting')).toBe(false);
    expect(isNotified(['directing'], 'directing')).toBe(true);
  });
});

describe('withGroupNotified', () => {
  const available: CreditGroup[] = ['directing', 'writing', 'acting'];

  it('turns one role off out of all roles', () => {
    expect(withGroupNotified(null, available, 'acting', false)).toEqual(['directing', 'writing']);
  });

  it('goes back to all roles once every role the person has is on', () => {
    expect(withGroupNotified(['directing', 'writing'], available, 'acting', true)).toBeNull();
  });

  it('never leaves the follow without a role', () => {
    expect(withGroupNotified(['directing'], available, 'directing', false)).toEqual(['directing']);
  });

  it('switches exactly the given role and keeps at least one on', () => {
    fc.assert(
      fc.property(
        availableArbitrary.chain((groups) =>
          fc.tuple(fc.constant(groups), notifyArbitrary(groups), fc.constantFrom(...groups)),
        ),
        fc.boolean(),
        ([groups, notifyGroups, group], isOn) => {
          const next = withGroupNotified(notifyGroups, groups, group, isOn);
          const notified = groups.filter((candidate) => isNotified(next, candidate));
          expect(notified.length).toBeGreaterThan(0);
          if (isOn) expect(isNotified(next, group)).toBe(true);
          for (const other of groups.filter((candidate) => candidate !== group)) {
            expect(isNotified(next, other)).toBe(isNotified(notifyGroups, other));
          }
        },
      ),
    );
  });
});

describe('isLastNotified', () => {
  const available: CreditGroup[] = ['directing', 'writing'];

  it('marks the only role that is still on', () => {
    expect(isLastNotified(['writing'], available, 'writing')).toBe(true);
    expect(isLastNotified(['writing'], available, 'directing')).toBe(false);
    expect(isLastNotified(null, available, 'writing')).toBe(false);
  });

  it('marks the single role of a person with one role', () => {
    expect(isLastNotified(null, ['acting'], 'acting')).toBe(true);
  });
});

import * as fc from 'fast-check';

import { isSetupStatus, restoreOutcomeIn, setupCodeIn } from './launcher-output';

const record = (fields: Record<string, unknown>): string => JSON.stringify(fields);
const noise = fc.oneof(
  fc.string().filter((line) => !line.includes('\n')),
  fc.constant('{broken'),
  fc.constant('[1,2]'),
  fc.constant(record({ message: 'stack.ready' })),
);

describe('launcher output', () => {
  it('finds the newest setup code among other log lines', () => {
    const logs = [
      'not json',
      record({ message: 'setup.code_issued', setup_code: 'AAAA1111' }),
      record({ message: 'other' }),
      record({ setup_code: 'BBBB2222', message: 'setup.code_issued' }),
    ].join('\n');

    expect(setupCodeIn(logs)).toBe('BBBB2222');
    expect(setupCodeIn(record({ message: 'stack.ready' }))).toBeNull();
  });

  it('is never thrown off by lines that are not launcher records', () => {
    fc.assert(
      fc.property(fc.array(noise), fc.stringMatching(/^[A-Z2-9]{8}$/), (lines, code) => {
        expect(setupCodeIn(lines.join('\n'))).toBeNull();
        expect(restoreOutcomeIn(lines.join('\n'))).toEqual({ status: 'unclear' });
        expect(setupCodeIn([...lines, record({ setup_code: code }), ...lines].join('\n'))).toBe(
          code,
        );
      }),
    );
  });

  it('tells the setup page from a start in progress', () => {
    expect(isSetupStatus('{"phase":"setup"}')).toBe(true);
    expect(isSetupStatus('{"phase":"starting"}')).toBe(false);
    expect(isSetupStatus('<html>setup</html>')).toBe(false);
  });

  it('reads the last word the launcher said about a restore', () => {
    const applied = record({ message: 'restore.applied', previous_data: 'ratingo-before.dump' });
    const failed = record({ message: 'restore.failed' });

    expect(restoreOutcomeIn(applied)).toEqual({
      status: 'applied',
      previousData: 'ratingo-before.dump',
    });
    expect(restoreOutcomeIn(record({ message: 'restore.applied' }))).toEqual({
      status: 'applied',
      previousData: null,
    });
    expect(restoreOutcomeIn([applied, failed].join('\n'))).toEqual({ status: 'failed' });
    expect(restoreOutcomeIn([failed, applied].join('\n'))).toMatchObject({ status: 'applied' });
  });
});

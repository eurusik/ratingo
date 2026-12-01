import { EXIT } from '../domain/exit-code';
import { type Options } from '../domain/invocation';
import { testCli } from '../test-support/fakes';

import { RuntimeFailure } from './ports';

const FILE = 'old/library';
const BEFORE = 'ratingo-before-restore-20261201-030000.dump';

const ready = (options: Partial<Options> = {}) => {
  const cli = testCli(options);
  cli.runtime.install('ratingo');
  cli.existingFiles.add(FILE);
  return cli;
};

describe('restore', () => {
  it('asks first and changes nothing on any answer but yes', async () => {
    const cli = ready();
    cli.terminal.answer = 'n';

    expect(await cli.perform('restore', FILE)).toBe(EXIT.FAILED);
    expect(cli.terminal.questions).toEqual([cli.messages.restoreQuestion(FILE)]);
    expect(cli.terminal.problems).toEqual([cli.messages.cancelled]);
    expect(cli.ratingo.calls).toEqual([]);
  });

  it.each([
    ['there is no terminal to ask in', { noInput: false }, null],
    ['--no-input is set', { noInput: true }, 'yes'],
  ])('needs --yes when %s', async (_case, options, answer) => {
    const cli = ready(options);
    cli.terminal.answer = answer;

    expect(await cli.perform('restore', FILE)).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.needsYes]);
    expect(cli.ratingo.calls).toEqual([]);
  });

  it('counts Ctrl-C at the question as an interruption, not as an answer', async () => {
    const cli = ready();
    cli.terminal.ask = async () => {
      cli.interruptions.interrupted = true;
      return '';
    };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.INTERRUPTED);
    expect(cli.terminal.problems).toEqual([cli.messages.interrupted]);
    expect(cli.ratingo.calls).toEqual([]);
  });

  it('hands the file over, restarts, reads how this run went and gives back the old data', async () => {
    const cli = ready({ assumeYes: true });

    expect(await cli.perform('restore', FILE)).toBe(EXIT.DONE);
    expect(cli.ratingo.calls).toEqual([
      `ask to restore /abs/${FILE}`,
      'read restore outcome',
      `copy ${BEFORE} to /abs/.`,
    ]);
    expect(cli.runtime.calls).toEqual(['restart ratingo']);
    expect(cli.terminal.results).toEqual([cli.messages.restoreDone]);
    expect(cli.terminal.notes).toEqual([cli.messages.restoring, cli.messages.restoreUndo(BEFORE)]);
  });

  it('has nothing to give back when the database was empty before', async () => {
    const cli = ready({ assumeYes: true });
    cli.ratingo.outcome = { status: 'applied', previousData: null };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.DONE);
    expect(cli.terminal.notes).toEqual([cli.messages.restoring]);
  });

  it('says where the old data stayed when it could not be copied out', async () => {
    const cli = ready({ assumeYes: true });
    cli.ratingo.copyFailure = 'disk-full';

    expect(await cli.perform('restore', FILE)).toBe(EXIT.DONE);
    expect(cli.terminal.results).toEqual([cli.messages.restoreDone]);
    expect(cli.terminal.problems).toEqual([cli.messages.previousDataStayedInside(BEFORE)]);
  });

  it('says the data is as it was only when Ratingo reported a failed restore', async () => {
    const cli = ready({ assumeYes: true });
    cli.ratingo.outcome = { status: 'failed' };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.restoreFailed]);
  });

  it('does not guess when Ratingo has not said how the restore went', async () => {
    const cli = ready({ assumeYes: true });
    cli.ratingo.outcome = { status: 'unclear' };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.restoreUnclear]);
  });

  it('does not call it done when the data is back but the site is not', async () => {
    const cli = ready({ assumeYes: true });
    cli.runtime.restart = async () => {
      cli.ratingo.currentPhase = 'starting';
    };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.NOT_READY);
    expect(cli.terminal.problems).toEqual([cli.messages.restoredButNotUp]);
    expect(cli.terminal.results).toEqual([]);
    expect(cli.terminal.notes).toContain(cli.messages.restoreUndo(BEFORE));
  });

  it('warns that the restore is still scheduled when the restart fails', async () => {
    const cli = ready({ assumeYes: true });
    cli.runtime.restart = async () => {
      throw new RuntimeFailure('other', 'Error: daemon is busy');
    };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([
      cli.messages.restoreStillPending,
      cli.messages.dockerSaid('Error: daemon is busy'),
    ]);
  });

  it('warns the same when Ctrl-C lands after the file was handed over', async () => {
    const cli = ready({ assumeYes: true });
    const askToRestore = cli.ratingo.askToRestore;
    cli.ratingo.askToRestore = async (name, hostFile) => {
      await askToRestore(name, hostFile);
      cli.interruptions.interrupted = true;
    };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.INTERRUPTED);
    expect(cli.runtime.calls).toEqual([]);
    expect(cli.terminal.problems).toEqual([
      cli.messages.restoreStillPending,
      cli.messages.interrupted,
    ]);
  });

  it('admits it does not know the result when Ctrl-C lands while Ratingo comes back', async () => {
    const cli = ready({ assumeYes: true });
    cli.runtime.restart = async () => {
      cli.ratingo.currentPhase = 'starting';
    };
    cli.clock.sleep = async () => {
      cli.interruptions.interrupted = true;
    };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.INTERRUPTED);
    expect(cli.terminal.problems).toEqual([cli.messages.restoreUnclear, cli.messages.interrupted]);
  });

  it('admits it does not know the result when Docker fails after the restart', async () => {
    const cli = ready({ assumeYes: true });
    cli.ratingo.restoreOutcomeOfThisRun = async () => {
      throw new RuntimeFailure('other', 'Error: daemon is busy');
    };

    expect(await cli.perform('restore', FILE)).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([
      cli.messages.restoreUnclear,
      cli.messages.dockerSaid('Error: daemon is busy'),
    ]);
  });

  it('passes on why Ratingo refused the file and does not restart', async () => {
    const cli = ready({ assumeYes: true });
    cli.ratingo.refusal = 'ratingo: Postgres could not read /data/backups/library.dump';

    expect(await cli.perform('restore', FILE)).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.ratingo.refusal]);
    expect(cli.runtime.calls).toEqual([]);
  });

  it('refuses a file that is not there', async () => {
    const cli = ready({ assumeYes: true });

    expect(await cli.perform('restore', 'missing.dump')).toBe(EXIT.MISUSE);
    expect(cli.terminal.problems).toEqual([cli.messages.fileMissing('missing.dump')]);
  });

  it('asks for an update when the installed version cannot restore', async () => {
    const cli = ready({ assumeYes: true });
    cli.ratingo.backsUp = false;

    expect(await cli.perform('restore', FILE)).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.backupNeedsUpdate]);
  });

  it('does not replace the data of an install that is still being set up', async () => {
    const cli = ready({ assumeYes: true });
    cli.ratingo.currentPhase = 'needs-setup';

    expect(await cli.perform('restore', FILE)).toBe(EXIT.NOT_READY);
    expect(cli.terminal.problems).toEqual([cli.messages.notReadyYet]);
    expect(cli.ratingo.calls).toEqual([]);
  });
});

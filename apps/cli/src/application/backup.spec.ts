import { EXIT } from '../domain/exit-code';
import { testCli } from '../test-support/fakes';

const running = () => {
  const cli = testCli();
  cli.runtime.install('ratingo');
  return cli;
};

describe('backup', () => {
  it('saves the backup here and gives both a sentence and the bare path', async () => {
    const cli = running();

    expect(await cli.perform('backup')).toBe(EXIT.DONE);
    expect(cli.ratingo.calls).toEqual(['save backup to /abs/.']);
    expect(cli.terminal.waitedFor).toEqual([cli.messages.savingBackup]);
    expect(cli.terminal.results).toEqual([
      cli.messages.backupSaved('/abs/./ratingo-manual-20261201-030405.dump'),
    ]);
    expect(cli.terminal.plainValues).toEqual(['/abs/./ratingo-manual-20261201-030405.dump']);
  });

  it('saves into the folder that was named', async () => {
    const cli = running();
    cli.existingFolders.add('out');

    await cli.perform('backup', 'out');

    expect(cli.ratingo.calls).toEqual(['save backup to /abs/out']);
  });

  it('asks for an update when the installed version cannot make backups', async () => {
    const cli = running();
    cli.ratingo.backsUp = false;

    expect(await cli.perform('backup')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.backupNeedsUpdate]);
    expect(cli.ratingo.calls).toEqual([]);
  });

  it('refuses a folder that is not there before doing anything', async () => {
    const cli = running();

    expect(await cli.perform('backup', 'nowhere')).toBe(EXIT.MISUSE);
    expect(cli.terminal.problems).toEqual([cli.messages.folderMissing('nowhere')]);
    expect(cli.ratingo.calls).toEqual([]);
  });

  it('passes on the reason when Ratingo could not make the backup', async () => {
    const cli = running();
    cli.ratingo.refusal = 'ratingo: Ratingo is not running yet.';

    expect(await cli.perform('backup')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual(['ratingo: Ratingo is not running yet.']);
  });

  it('says so when Ratingo made a backup but did not say where', async () => {
    const cli = running();
    cli.ratingo.saysWhereBackupIs = false;

    expect(await cli.perform('backup')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.backupPathUnknown]);
  });

  it.each([
    ['not installed', undefined, EXIT.NOT_INSTALLED],
    ['stopped', { running: false }, EXIT.NOT_READY],
  ] as const)('needs a running Ratingo, not one that is %s', async (_case, container, exitCode) => {
    const cli = testCli();
    if (container) cli.runtime.install('ratingo', container);

    expect(await cli.perform('backup')).toBe(exitCode);
    expect(cli.ratingo.calls).toEqual([]);
  });

  it.each(['starting', 'needs-setup'] as const)(
    'does not promise a backup while Ratingo is %s',
    async (phase) => {
      const cli = running();
      cli.ratingo.currentPhase = phase;

      expect(await cli.perform('backup')).toBe(EXIT.NOT_READY);
      expect(cli.terminal.problems).toEqual([cli.messages.notReadyYet]);
      expect(cli.ratingo.calls).toEqual([]);
    },
  );
});

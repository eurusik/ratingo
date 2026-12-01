import { BackupNotLocated, RefusedByRatingo, RuntimeFailure } from '../application/ports';
import { failing, scriptedDocker } from '../test-support/scripted-docker';

import { DockerRatingo } from './docker-ratingo';

const HEALTH = 'http://127.0.0.1:8080/api/health';
const SETUP = 'http://127.0.0.1:8080/setup/status';

describe('DockerRatingo', () => {
  describe('phase', () => {
    it('is ready when the site answers', async () => {
      const docker = scriptedDocker();

      expect(await new DockerRatingo(docker.run).phase('ratingo')).toBe('ready');
      expect(docker.lines()).toEqual([`exec ratingo wget -q -T 5 -O /dev/null ${HEALTH}`]);
    });

    it('needs setup when only the setup page answers', async () => {
      const docker = scriptedDocker((line) =>
        line.endsWith(HEALTH) ? failing('') : { stdout: '{"phase":"setup"}\n' },
      );

      expect(await new DockerRatingo(docker.run).phase('ratingo')).toBe('needs-setup');
      expect(docker.lines()[1]).toBe(`exec ratingo wget -q -T 5 -O - ${SETUP}`);
    });

    it.each([
      ['nothing answers yet', failing('')],
      ['the setup page is past setup', { stdout: '{"phase":"starting"}\n' }],
    ])('is still starting when %s', async (_case, setupAnswer) => {
      const docker = scriptedDocker((line) => (line.endsWith(HEALTH) ? failing('') : setupAnswer));

      expect(await new DockerRatingo(docker.run).phase('ratingo')).toBe('starting');
    });

    it('can be cut short, because it changes nothing', async () => {
      const docker = scriptedDocker();

      await new DockerRatingo(docker.run).phase('ratingo');

      expect(docker.calls.every(({ options }) => options.abortable)).toBe(true);
    });
  });

  it('finds the setup code in the last part of the log', async () => {
    const docker = scriptedDocker(() => ({
      stderr: '{"message":"setup.waiting","setup_code":"ABCD2345"}\n',
    }));

    expect(await new DockerRatingo(docker.run).setupCode('ratingo')).toBe('ABCD2345');
    expect(docker.lines()).toEqual(['logs --tail 2000 ratingo']);
  });

  it('knows whether the installed version has the backup command', async () => {
    const withCommand = scriptedDocker();
    const without = scriptedDocker(() => failing(''));

    expect(await new DockerRatingo(withCommand.run).handlesBackups('ratingo')).toBe(true);
    expect(await new DockerRatingo(without.run).handlesBackups('ratingo')).toBe(false);
  });

  describe('saveBackupTo', () => {
    it('copies out the file Ratingo names and returns its name', async () => {
      const docker = scriptedDocker((line) =>
        line.includes('backup --quiet')
          ? { stdout: '/data/backups/ratingo-manual-20261201-030405.dump\n' }
          : undefined,
      );

      expect(await new DockerRatingo(docker.run).saveBackupTo('ratingo', '/home/me')).toBe(
        'ratingo-manual-20261201-030405.dump',
      );
      expect(docker.lines()).toEqual([
        'exec ratingo ratingo backup --quiet',
        'cp ratingo:/data/backups/ratingo-manual-20261201-030405.dump /home/me',
      ]);
    });

    it('passes on why Ratingo refused, wherever it wrote the reason', async () => {
      const onStdout = scriptedDocker(() => ({
        exitCode: 1,
        stdout: 'Ratingo is not running yet.\n',
      }));
      const onStderr = scriptedDocker(() => failing('ratingo: the disk is full\n'));

      await expect(new DockerRatingo(onStdout.run).saveBackupTo('ratingo', '.')).rejects.toThrow(
        new RefusedByRatingo('Ratingo is not running yet.'),
      );
      await expect(new DockerRatingo(onStderr.run).saveBackupTo('ratingo', '.')).rejects.toThrow(
        new RefusedByRatingo('ratingo: the disk is full'),
      );
    });

    it('copies nothing when the answer is not a backup path', async () => {
      const docker = scriptedDocker(() => ({ stdout: 'Backup saved.\n' }));

      await expect(new DockerRatingo(docker.run).saveBackupTo('ratingo', '.')).rejects.toThrow(
        BackupNotLocated,
      );
      expect(docker.lines()).toHaveLength(1);
    });
  });

  describe('askToRestore', () => {
    it('puts the file among the backups under a .dump name and asks for it by that name', async () => {
      const docker = scriptedDocker();

      await new DockerRatingo(docker.run).askToRestore('ratingo', '/home/me/library');

      expect(docker.lines()).toEqual([
        'exec ratingo mkdir -p /data/backups',
        'cp /home/me/library ratingo:/data/backups/library.dump',
        'exec ratingo ratingo restore library.dump',
      ]);
    });

    it('passes on why Ratingo refused the file', async () => {
      const docker = scriptedDocker((line) =>
        line.includes('restore') ? failing('ratingo: this is not a backup\n') : undefined,
      );

      await expect(
        new DockerRatingo(docker.run).askToRestore('ratingo', '/home/me/library'),
      ).rejects.toThrow(new RefusedByRatingo('ratingo: this is not a backup'));
    });

    it('fails as Docker does when the file cannot be copied in', async () => {
      const docker = scriptedDocker((line) =>
        line.startsWith('cp') ? failing('no space left on device') : undefined,
      );

      await expect(
        new DockerRatingo(docker.run).askToRestore('ratingo', '/home/me/library'),
      ).rejects.toThrow(RuntimeFailure);
    });
  });

  it('reads the restore outcome from the moment the container itself says it started', async () => {
    const startedAt = '2026-12-01T03:00:00.123456789Z';
    const docker = scriptedDocker((line) =>
      line.startsWith('inspect')
        ? { stdout: `${startedAt}\n` }
        : { stdout: '{"message":"restore.applied","previous_data":"before.dump"}\n' },
    );

    expect(await new DockerRatingo(docker.run).restoreOutcomeOfThisRun('ratingo')).toEqual({
      status: 'applied',
      previousData: 'before.dump',
    });
    expect(docker.lines()).toEqual([
      'inspect --type container --format {{.State.StartedAt}} ratingo',
      `logs --since ${startedAt} ratingo`,
    ]);
  });

  it('copies a named backup out of the container', async () => {
    const docker = scriptedDocker();

    await new DockerRatingo(docker.run).copyBackupTo('ratingo', 'before.dump', '/home/me');

    expect(docker.lines()).toEqual(['cp ratingo:/data/backups/before.dump /home/me']);
  });
});

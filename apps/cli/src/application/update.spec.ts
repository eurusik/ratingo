import { EXIT } from '../domain/exit-code';
import { IMAGE, testCli } from '../test-support/fakes';

import { RuntimeFailure } from './ports';

const installed = (shell = {}) => {
  const cli = testCli({}, shell);
  cli.runtime.install('ratingo', {
    port: { hostAddress: '127.0.0.1', hostPort: '9000' },
    data: { kind: 'folder', source: '/srv/ratingo' },
    settings: { PATH: '/bin', TMDB_API_KEY: 'key' },
  });
  cli.runtime.images.set(IMAGE, 'sha256:old');
  return cli;
};

const withNewVersion = (shell = {}) => {
  const cli = installed(shell);
  cli.runtime.pulledImageId = 'sha256:new';
  return cli;
};

describe('update', () => {
  it('leaves everything alone when the image did not change', async () => {
    const cli = installed();

    expect(await cli.perform('update')).toBe(EXIT.DONE);
    expect(cli.runtime.calls).toEqual([`pull ${IMAGE}`]);
    expect(cli.terminal.results).toEqual([cli.messages.upToDate]);
  });

  it('replaces the container with the same port, data and keys, and removes the old one last', async () => {
    const cli = withNewVersion();

    expect(await cli.perform('update')).toBe(EXIT.DONE);
    expect(cli.runtime.calls).toEqual([
      `pull ${IMAGE}`,
      'stop ratingo',
      'rename ratingo ratingo-previous',
      `create ratingo ${IMAGE} 9000 /srv/ratingo`,
      'remove ratingo-previous',
    ]);
    expect(cli.runtime.containers.get('ratingo')).toMatchObject({
      imageId: 'sha256:new',
      settings: { TMDB_API_KEY: 'key' },
      port: { hostAddress: '127.0.0.1', hostPort: '9000' },
    });
    expect(cli.terminal.notes).toEqual([cli.messages.updated]);
  });

  it('says it is downloading, and how far it got, once a new version starts to arrive', async () => {
    const cli = withNewVersion();
    cli.runtime.pullProgress = [
      { done: 4, total: 18 },
      { done: 18, total: 18 },
    ];

    expect(await cli.perform('update')).toBe(EXIT.DONE);
    expect(cli.terminal.waitedFor[0]).toBe(cli.messages.checkingForUpdate);
    expect(cli.terminal.relabeledTo).toEqual([
      `${cli.messages.downloadingUpdate} · 4/18`,
      `${cli.messages.downloadingUpdate} · 18/18`,
    ]);
  });

  it('keeps saying it is checking when nothing new arrives', async () => {
    const cli = installed();

    await cli.perform('update');

    expect(cli.terminal.relabeledTo).toEqual([]);
  });

  it('follows the image the install was made from, not the default one', async () => {
    const cli = installed();
    const pinned = 'ghcr.io/eurusik/ratingo:2.3';
    cli.runtime.install('ratingo', { image: pinned });
    cli.runtime.images.set(pinned, 'sha256:old');

    expect(await cli.perform('update')).toBe(EXIT.DONE);
    expect(cli.runtime.calls).toEqual([`pull ${pinned}`]);
  });

  it('moves to another image only when one is asked for', async () => {
    const chosen = 'ghcr.io/eurusik/ratingo:edge';
    const cli = installed({ RATINGO_IMAGE: chosen });
    cli.runtime.pulledImageId = 'sha256:edge';

    expect(await cli.perform('update')).toBe(EXIT.DONE);
    expect(cli.runtime.containers.get('ratingo')?.image).toBe(chosen);
  });

  it('refuses to replace a container that keeps its data inside itself', async () => {
    const cli = withNewVersion();
    cli.runtime.install('ratingo', { data: null });

    expect(await cli.perform('update')).toBe(EXIT.FAILED);
    expect(cli.runtime.calls).toEqual([]);
    expect(cli.terminal.problems).toEqual([cli.messages.updateNeedsDataFolder]);
  });

  it('puts the old container back, running, when the new one cannot be created', async () => {
    const cli = withNewVersion();
    cli.runtime.createFailure = 'disk-full';

    expect(await cli.perform('update')).toBe(EXIT.FAILED);
    expect(cli.runtime.containers.get('ratingo')).toMatchObject({
      imageId: 'sha256:old',
      running: true,
    });
    expect(cli.runtime.containers.has('ratingo-previous')).toBe(false);
    expect(cli.terminal.problems).toEqual([cli.messages.diskFull, cli.messages.updateRolledBack]);
  });

  it('does not tell the owner of a working install to pick another port', async () => {
    const cli = withNewVersion();
    cli.runtime.createFailure = 'port-busy';

    await cli.perform('update');

    expect(cli.terminal.problems).toEqual([
      cli.messages.portBusyForExisting('9000'),
      cli.messages.updateRolledBack,
    ]);
  });

  it('leaves a stopped install stopped when the update fails', async () => {
    const cli = withNewVersion();
    cli.runtime.install('ratingo', { running: false });
    cli.runtime.createFailure = 'other';

    await cli.perform('update');

    expect(cli.runtime.containers.get('ratingo')).toMatchObject({ running: false });
    expect(cli.runtime.calls).not.toContain('start ratingo');
  });

  it('changes nothing when Ctrl-C lands during the download', async () => {
    const cli = withNewVersion();
    const pull = cli.runtime.pull;
    cli.runtime.pull = async (image) => {
      cli.interruptions.interrupted = true;
      return pull(image);
    };

    expect(await cli.perform('update')).toBe(EXIT.INTERRUPTED);
    expect(cli.runtime.calls).toEqual([`pull ${IMAGE}`]);
    expect(cli.terminal.problems).toEqual([cli.messages.interrupted]);
  });

  it('starts the old version again when Ctrl-C lands while it is being stopped', async () => {
    const cli = withNewVersion();
    const stop = cli.runtime.stop;
    cli.runtime.stop = async (name) => {
      cli.interruptions.interrupted = true;
      await stop(name);
    };

    expect(await cli.perform('update')).toBe(EXIT.INTERRUPTED);
    expect(cli.runtime.calls).toEqual([`pull ${IMAGE}`, 'stop ratingo', 'start ratingo']);
    expect(cli.runtime.containers.get('ratingo')).toMatchObject({
      imageId: 'sha256:old',
      running: true,
    });
  });

  it('finishes the swap when Ctrl-C lands after the new container exists', async () => {
    const cli = withNewVersion();
    cli.ratingo.currentPhase = 'starting';
    const create = cli.runtime.create;
    cli.runtime.create = async (plan) => {
      await create(plan);
      cli.interruptions.interrupted = true;
    };

    expect(await cli.perform('update')).toBe(EXIT.INTERRUPTED);
    expect(cli.runtime.containers.get('ratingo')).toMatchObject({ imageId: 'sha256:new' });
    expect(cli.runtime.containers.has('ratingo-previous')).toBe(false);
  });

  it('does not call the version newest when it could not reach the registry', async () => {
    const cli = installed();
    cli.runtime.pullSucceeds = false;

    expect(await cli.perform('update')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.offline]);
    expect(cli.terminal.results).toEqual([]);
  });

  it.each(['starting', 'stopped'] as const)(
    'does not claim success when the new version ends up %s',
    async (ending) => {
      const cli = withNewVersion();
      cli.ratingo.currentPhase = 'starting';
      if (ending === 'stopped') {
        const sleep = cli.clock.sleep;
        cli.clock.sleep = async (seconds) => {
          await sleep(seconds);
          const container = cli.runtime.containers.get('ratingo');
          if (container) cli.runtime.containers.set('ratingo', { ...container, running: false });
        };
      }

      expect(await cli.perform('update')).toBe(EXIT.NOT_READY);
      expect(cli.terminal.problems).toEqual([cli.messages.updateNotReady]);
      expect(cli.terminal.notes).not.toContain(cli.messages.updated);
    },
  );

  it('counts the update as done when only the parked old container could not be removed', async () => {
    const cli = withNewVersion();
    const remove = cli.runtime.remove;
    cli.runtime.remove = async (name) => {
      if (name === 'ratingo-previous') throw new RuntimeFailure('other', 'Error: daemon is busy');
      await remove(name);
    };

    expect(await cli.perform('update')).toBe(EXIT.DONE);
    expect(cli.terminal.notes).toEqual([cli.messages.updated]);
  });

  it('says it could not download when the image is nowhere to be found', async () => {
    const cli = installed();
    cli.runtime.images.clear();
    cli.runtime.pullSucceeds = false;

    expect(await cli.perform('update')).toBe(EXIT.FAILED);
    expect(cli.terminal.problems).toEqual([cli.messages.cannotDownload]);
  });

  it('says there is nothing to update when Ratingo is not installed', async () => {
    const cli = testCli();

    expect(await cli.perform('update')).toBe(EXIT.NOT_INSTALLED);
  });
});

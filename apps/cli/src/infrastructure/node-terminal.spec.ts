import { PassThrough } from 'node:stream';

import { type Card } from '../application/ports';
import { UNPAINTED_LOOK } from '../test-support/looks';
import { withoutStyling } from '../test-support/styling';

import { NodeTerminal } from './node-terminal';
import { type Look, PLAIN_LOOK } from './terminal-look';

const CARD: Card = {
  badge: { text: 'running', tone: 'good' },
  rows: [['Address', 'http://localhost:8080']],
};
const CTRL_C = '\u0003';
const SHOW_CURSOR = '\u001b[?25h';
const CLEAN_LINE = `\r\u001b[2K${SHOW_CURSOR}`;

interface Scene {
  look?: Look;
  quiet?: boolean;
  stdinIsTTY?: boolean;
  readsKeys?: boolean;
}

const terminalWith = ({
  look = PLAIN_LOOK,
  quiet = false,
  stdinIsTTY = false,
  readsKeys = false,
}: Scene = {}) => {
  const written = { stdout: '', stderr: '' };
  const interruptions: string[] = [];
  const stdout = new PassThrough().on('data', (chunk: Buffer) => (written.stdout += chunk));
  const stderr = Object.assign(new PassThrough(), { isTTY: readsKeys }).on(
    'data',
    (chunk: Buffer) => (written.stderr += chunk),
  );
  const stdin = Object.assign(new PassThrough(), { isTTY: stdinIsTTY });
  const terminal = new NodeTerminal({
    quiet,
    streams: { stdin, stdout, stderr },
    looks: { stdout: look, stderr: look },
    interruptedAtQuestion: () => void interruptions.push('interrupted'),
  });
  return { terminal, written, stdin, interruptions };
};

describe('NodeTerminal', () => {
  it('writes results to stdout and everything else to stderr', () => {
    const { terminal, written } = terminalWith();

    terminal.result('Copy saved: /a.dump');
    terminal.text('log line');
    terminal.note('Starting Ratingo.');
    terminal.problem('Port 8080 is busy');

    expect(written.stdout).toBe('Copy saved: /a.dump\nlog line\n');
    expect(written.stderr).toBe('Starting Ratingo.\nPort 8080 is busy\n');
  });

  it('gives another program the bare value and a person the sentence', () => {
    const piped = terminalWith();
    const shown = terminalWith({ look: UNPAINTED_LOOK });

    piped.terminal.result('Copy saved: /a.dump', '/a.dump');
    shown.terminal.result('Copy saved: /a.dump', '/a.dump');

    expect(piped.written.stdout).toBe('/a.dump\n');
    expect(shown.written.stdout).toBe('✔ Copy saved: /a.dump\n');
  });

  it('draws a card for a person and one plain line for a program', () => {
    const piped = terminalWith();
    const shown = terminalWith({ look: UNPAINTED_LOOK });

    piped.terminal.card(CARD, 'Ratingo is running: http://localhost:8080');
    shown.terminal.card(CARD, 'Ratingo is running: http://localhost:8080');

    expect(piped.written.stdout).toBe('Ratingo is running: http://localhost:8080\n');
    expect(shown.written.stdout.split('\n')[0].startsWith('╭')).toBe(true);
    expect(shown.written.stdout).toContain('http://localhost:8080');
  });

  it('leaves the help untouched for a program and gives it a title mark for a person', () => {
    const piped = terminalWith();
    const shown = terminalWith({ look: UNPAINTED_LOOK });

    piped.terminal.help('Ratingo\n\nUsage:');
    shown.terminal.help('Ratingo\n\nUsage:');

    expect(piped.written.stdout).toBe('Ratingo\n\nUsage:\n');
    expect(shown.written.stdout).toBe('▶ Ratingo\n\nUsage:\n');
  });

  it('keeps progress notes to itself when quiet, but never a problem', () => {
    const { terminal, written } = terminalWith({ quiet: true });

    terminal.note('Starting Ratingo.');
    terminal.problem('Port 8080 is busy');

    expect(written.stderr).toBe('Port 8080 is busy\n');
  });

  describe('ask', () => {
    it('cannot ask without a terminal to ask in', async () => {
      const { terminal, written } = terminalWith();

      expect(await terminal.ask('Continue? ')).toBeNull();
      expect(written.stderr).toBe('');
    });

    it('asks on stderr and returns what was typed', async () => {
      const { terminal, written, stdin } = terminalWith({ stdinIsTTY: true });

      const answer = terminal.ask('Continue? ');
      stdin.write('yes\n');

      expect(await answer).toBe('yes');
      expect(written.stderr).toContain('Continue? ');
      expect(written.stdout).toBe('');
    });

    it('takes the end of the input for no answer', async () => {
      const { terminal, stdin } = terminalWith({ stdinIsTTY: true });

      const answer = terminal.ask('Continue? ');
      stdin.end();

      expect(await answer).toBe('');
    });

    it('reports Ctrl-C at the question instead of hanging on it', async () => {
      const { terminal, stdin, interruptions } = terminalWith({
        stdinIsTTY: true,
        readsKeys: true,
      });

      const answer = terminal.ask('Continue? ');
      stdin.write(CTRL_C);

      expect(await answer).toBe('');
      expect(interruptions).toEqual(['interrupted']);
    });
  });

  describe('whileWaiting', () => {
    it('shows a spinner while waiting and leaves a clean line behind', async () => {
      jest.useFakeTimers();
      try {
        const { terminal, written } = terminalWith({ look: UNPAINTED_LOOK });

        const done = terminal.whileWaiting('Waiting for Ratingo', async () => {
          await jest.advanceTimersByTimeAsync(200);
          return 'ready';
        });

        expect(await done).toBe('ready');
        expect(withoutStyling(written.stderr)).toContain('⠋ Waiting for Ratingo');
        expect(withoutStyling(written.stderr)).toContain('⠙ Waiting for Ratingo');
        expect(written.stderr.endsWith(CLEAN_LINE)).toBe(true);
      } finally {
        jest.useRealTimers();
      }
    });

    it('stops the spinner and restores the cursor even when the work fails', async () => {
      const { terminal, written } = terminalWith({ look: UNPAINTED_LOOK });

      await expect(
        terminal.whileWaiting('Waiting', async () => {
          throw new Error('docker is gone');
        }),
      ).rejects.toThrow('docker is gone');
      expect(written.stderr.endsWith(SHOW_CURSOR)).toBe(true);
    });

    it('clears the spinner before anything else is said', async () => {
      const { terminal, written } = terminalWith({ look: UNPAINTED_LOOK });

      await terminal.whileWaiting('Waiting', async () => {
        terminal.problem('Interrupting.');
      });

      expect(written.stderr.endsWith(`${CLEAN_LINE}✖ Interrupting.\n`)).toBe(true);
    });

    it('restores the cursor when the program has to leave mid-wait', async () => {
      const { terminal, written } = terminalWith({ look: UNPAINTED_LOOK });
      let leave = (): void => undefined;

      const waiting = terminal.whileWaiting(
        'Waiting',
        () =>
          new Promise<void>((resolve) => {
            leave = resolve;
          }),
      );
      terminal.release();

      expect(written.stderr.endsWith(CLEAN_LINE)).toBe(true);
      leave();
      await waiting;
    });

    it.each([
      ['the output is not a terminal', {}],
      ['it was asked to be quiet', { look: UNPAINTED_LOOK, quiet: true }],
    ])('does not animate when %s', async (_case, scene) => {
      const { terminal, written } = terminalWith(scene);

      await terminal.whileWaiting('Waiting', async () => undefined);

      expect(written.stderr).toBe('');
    });
  });
});

import { createInterface } from 'node:readline';

import { type Card, type HelpHeading, type Terminal } from '../application/ports';

import { bannerFrames, plainTitle, standingLine } from './terminal-banner';
import { cardLines } from './terminal-card';
import { type Look } from './terminal-look';
import {
  CLEAR_LINE,
  cursorUp,
  HIDE_CURSOR,
  type Mark,
  marked,
  SHOW_CURSOR,
  spinning,
  styledHelp,
  symbolsOf,
} from './terminal-style';

type OutputStream = NodeJS.WritableStream & { columns?: number };

export interface TerminalStreams {
  stdin: NodeJS.ReadableStream & { isTTY?: boolean };
  stdout: OutputStream;
  stderr: OutputStream;
}

export interface TerminalSetup {
  quiet: boolean;
  streams: TerminalStreams;
  looks: { stdout: Look; stderr: Look };
  interruptedAtQuestion(): void;
}

const FRAME_MS = 80;
const BANNER_FRAME_MS = 25;
const DEFAULT_COLUMNS = 80;

const pause = (milliseconds: number): Promise<void> =>
  new Promise((resume) => {
    setTimeout(resume, milliseconds);
  });
const NEW_LINE = '\n';
const NO_ANSWER = '';
const KEEP_LABEL = (): void => undefined;

export class NodeTerminal implements Terminal {
  private spinner: NodeJS.Timeout | null = null;
  private spinnerLabel = '';
  private unveiling: OutputStream | null = null;

  constructor(private readonly setup: TerminalSetup) {}

  result(line: string, plainValue?: string): void {
    const look = this.setup.looks.stdout;
    this.print(look.decorated ? marked(look, 'done', line) : (plainValue ?? line));
  }

  card(card: Card, plainLine: string): void {
    const look = this.setup.looks.stdout;
    this.print(look.decorated ? cardLines(look, card).join(NEW_LINE) : plainLine);
  }

  async help(text: string, { commandVersion, standing }: HelpHeading): Promise<void> {
    const look = this.setup.looks.stdout;
    if (!look.decorated) {
      this.print(`${plainTitle(commandVersion)}${NEW_LINE}${NEW_LINE}${text}`);
      return;
    }
    const found = standing();
    await this.unveil(this.setup.streams.stdout, look, commandVersion);
    const known = await found;
    const state = known ? `${NEW_LINE}${standingLine(look, known)}${NEW_LINE}` : '';
    this.print(`${state}${NEW_LINE}${styledHelp(look, text)}`);
  }

  async welcome(commandVersion: string | null): Promise<void> {
    const look = this.setup.looks.stderr;
    if (!look.decorated || this.setup.quiet) return;
    await this.unveil(this.setup.streams.stderr, look, commandVersion);
    this.setup.streams.stderr.write(NEW_LINE);
  }

  text(body: string): void {
    this.print(body);
  }

  note(line: string): void {
    if (!this.setup.quiet) this.say('step', line);
  }

  problem(line: string): void {
    this.say('problem', line);
  }

  ask(question: string): Promise<string | null> {
    const { stdin, stderr } = this.setup.streams;
    if (stdin.isTTY !== true) return Promise.resolve(null);
    this.release();
    const reader = createInterface({ input: stdin, output: stderr });
    return new Promise((resolve) => {
      reader.once('SIGINT', () => {
        stderr.write(NEW_LINE);
        this.setup.interruptedAtQuestion();
        reader.close();
      });
      reader.once('close', () => resolve(NO_ANSWER));
      reader.question(question, (answer) => {
        resolve(answer);
        reader.close();
      });
    });
  }

  async whileWaiting<T>(
    label: string,
    work: (relabel: (label: string) => void) => Promise<T>,
  ): Promise<T> {
    const relabel = this.spin(label)
      ? (next: string) => {
          this.spinnerLabel = next;
        }
      : KEEP_LABEL;
    try {
      return await work(relabel);
    } finally {
      this.release();
    }
  }

  release(): void {
    if (this.unveiling) {
      this.unveiling.write(SHOW_CURSOR);
      this.unveiling = null;
    }
    if (!this.spinner) return;
    clearInterval(this.spinner);
    this.spinner = null;
    this.setup.streams.stderr.write(`${CLEAR_LINE}${SHOW_CURSOR}`);
  }

  private async unveil(
    stream: OutputStream,
    look: Look,
    commandVersion: string | null,
  ): Promise<void> {
    this.release();
    const frames = bannerFrames(look, commandVersion, stream.columns ?? DEFAULT_COLUMNS);
    const moves = look.colors !== 'none' && !this.setup.quiet && frames.length > 1;
    const shown = moves ? frames : frames.slice(-1);
    this.unveiling = stream;
    stream.write(HIDE_CURSOR);
    for (const [index, frame] of shown.entries()) {
      if (index > 0) {
        await pause(BANNER_FRAME_MS);
        stream.write(cursorUp(frame.length));
      }
      stream.write(`${frame.join(NEW_LINE)}${NEW_LINE}`);
    }
    stream.write(SHOW_CURSOR);
    this.unveiling = null;
  }

  private print(shown: string): void {
    this.release();
    this.setup.streams.stdout.write(`${shown}${NEW_LINE}`);
  }

  private say(mark: Mark, line: string): void {
    this.release();
    const look = this.setup.looks.stderr;
    const shown = look.decorated ? marked(look, mark, line) : line;
    this.setup.streams.stderr.write(`${shown}${NEW_LINE}`);
  }

  private spin(label: string): boolean {
    const look = this.setup.looks.stderr;
    const { stderr } = this.setup.streams;
    if (this.setup.quiet || !look.decorated || this.spinner) return false;
    const frames = symbolsOf(look).spinner;
    let frame = 0;
    this.spinnerLabel = label;
    const draw = (): void => {
      stderr.write(`${CLEAR_LINE}${spinning(look, frames[frame], this.spinnerLabel)}`);
      frame = (frame + 1) % frames.length;
    };
    stderr.write(HIDE_CURSOR);
    draw();
    this.spinner = setInterval(draw, FRAME_MS);
    return true;
  }
}

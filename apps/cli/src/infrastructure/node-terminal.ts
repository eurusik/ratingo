import { createInterface } from 'node:readline';

import { type Card, type Terminal } from '../application/ports';

import { cardLines } from './terminal-card';
import { type Look } from './terminal-look';
import {
  CLEAR_LINE,
  HIDE_CURSOR,
  type Mark,
  marked,
  SHOW_CURSOR,
  spinning,
  styledHelp,
  symbolsOf,
} from './terminal-style';

export interface TerminalStreams {
  stdin: NodeJS.ReadableStream & { isTTY?: boolean };
  stdout: NodeJS.WritableStream;
  stderr: NodeJS.WritableStream;
}

export interface TerminalSetup {
  quiet: boolean;
  streams: TerminalStreams;
  looks: { stdout: Look; stderr: Look };
  interruptedAtQuestion(): void;
}

const FRAME_MS = 80;
const NEW_LINE = '\n';
const NO_ANSWER = '';

export class NodeTerminal implements Terminal {
  private spinner: NodeJS.Timeout | null = null;

  constructor(private readonly setup: TerminalSetup) {}

  result(line: string, plainValue?: string): void {
    const look = this.setup.looks.stdout;
    this.print(look.decorated ? marked(look, 'done', line) : (plainValue ?? line));
  }

  card(card: Card, plainLine: string): void {
    const look = this.setup.looks.stdout;
    this.print(look.decorated ? cardLines(look, card).join(NEW_LINE) : plainLine);
  }

  help(text: string): void {
    const look = this.setup.looks.stdout;
    this.print(look.decorated ? styledHelp(look, text) : text);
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

  async whileWaiting<T>(label: string, work: () => Promise<T>): Promise<T> {
    this.spin(label);
    try {
      return await work();
    } finally {
      this.release();
    }
  }

  release(): void {
    if (!this.spinner) return;
    clearInterval(this.spinner);
    this.spinner = null;
    this.setup.streams.stderr.write(`${CLEAR_LINE}${SHOW_CURSOR}`);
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

  private spin(label: string): void {
    const look = this.setup.looks.stderr;
    const { stderr } = this.setup.streams;
    if (this.setup.quiet || !look.decorated || this.spinner) return;
    const frames = symbolsOf(look).spinner;
    let frame = 0;
    const draw = (): void => {
      stderr.write(`${CLEAR_LINE}${spinning(look, frames[frame], label)}`);
      frame = (frame + 1) % frames.length;
    };
    stderr.write(HIDE_CURSOR);
    draw();
    this.spinner = setInterval(draw, FRAME_MS);
  }
}

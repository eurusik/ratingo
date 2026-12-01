import { Interrupted, type Interruptions } from '../application/ports';

const SIGNALS = ['SIGINT', 'SIGTERM'] as const;

export interface SignalSource {
  on(signal: (typeof SIGNALS)[number], listener: () => void): unknown;
}

export interface AbortSource {
  readonly interrupted: boolean;
  whenInterrupted(react: () => void): () => void;
}

export interface InterruptionReactions {
  announce(): void;
  exitAtOnce(): void;
}

export class Interruption implements Interruptions, AbortSource {
  private asked = false;
  private readonly watchers = new Set<() => void>();

  constructor(private readonly reactions: InterruptionReactions) {}

  get interrupted(): boolean {
    return this.asked;
  }

  checkpoint(): void {
    if (this.asked) throw new Interrupted();
  }

  whenInterrupted(react: () => void): () => void {
    this.watchers.add(react);
    return () => {
      this.watchers.delete(react);
    };
  }

  interrupt(): void {
    if (this.asked) {
      this.reactions.exitAtOnce();
      return;
    }
    this.asked = true;
    this.reactions.announce();
    for (const react of [...this.watchers]) react();
  }

  listenTo(signals: SignalSource): void {
    for (const signal of SIGNALS) signals.on(signal, () => this.interrupt());
  }
}

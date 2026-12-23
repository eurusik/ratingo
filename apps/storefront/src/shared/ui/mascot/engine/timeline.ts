import { clamp, lerp } from './geometry';
import { ease, type Move, type Params, type Tween } from './move';

interface RunningTween<Key extends string> extends Tween<Key> {
  startsAt: number;
  yieldsAt: number;
  from?: number;
}

export class Timeline<Key extends string> {
  readonly values: Params<Key>;
  private running: RunningTween<Key>[] = [];
  private seconds = 0;

  constructor(private readonly rest: Params<Key>) {
    this.values = { ...rest };
  }

  get now(): number {
    return this.seconds;
  }

  get isMoving(): boolean {
    return this.running.length > 0;
  }

  play({ tweens, startsFrom }: Move<Key>): void {
    if (startsFrom) {
      this.running = [];
      Object.assign(this.values, this.rest, startsFrom);
    }
    const takeovers = new Map<Key, number>();
    for (const { key, at } of tweens) {
      takeovers.set(key, Math.min(takeovers.get(key) ?? Infinity, this.seconds + at));
    }
    this.running = [
      ...this.running.map((tween) => ({
        ...tween,
        yieldsAt: Math.min(tween.yieldsAt, takeovers.get(tween.key) ?? Infinity),
      })),
      ...tweens.map((tween) => ({
        ...tween,
        startsAt: this.seconds + tween.at,
        yieldsAt: Infinity,
      })),
    ];
  }

  advance(seconds: number): void {
    this.seconds += seconds;
    if (!this.isMoving) return;
    this.running = this.running.filter((tween) => !this.runTween(tween));
  }

  private runTween(tween: RunningTween<Key>): boolean {
    if (this.seconds > tween.yieldsAt || tween.startsAt >= tween.yieldsAt) return true;
    if (this.seconds < tween.startsAt) return false;
    tween.from ??= this.values[tween.key];
    const progress = clamp((this.seconds - tween.startsAt) / tween.duration);
    this.values[tween.key] = lerp(tween.from, tween.to, ease(tween.easing, progress));
    return progress >= 1;
  }
}

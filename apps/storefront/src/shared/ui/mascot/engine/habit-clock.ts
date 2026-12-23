import type { Move } from './move';
import type { Habits, SharedKey } from './pose';
import { blinkOnce, twitchEar } from './shared-moves';

export type RandomSource = () => number;

const FIRST_BLINK_SECONDS = 1.6;
const FIRST_TWITCH_SECONDS = 2.4;
const FIRST_GAG_SECONDS = 5;
const TWITCH_EVERY = [3, 7] as const;

export class HabitClock<Key extends string> {
  private readonly nextAt = {
    blink: FIRST_BLINK_SECONDS,
    twitch: FIRST_TWITCH_SECONDS,
    gag: FIRST_GAG_SECONDS,
  };
  private gagTurn = 0;

  constructor(
    private readonly habits: Habits<Key | SharedKey>,
    private readonly random: RandomSource,
  ) {}

  restUntil(seconds: number): void {
    this.nextAt.gag = seconds + this.between(this.habits.gagEvery);
  }

  takeDueMoves(now: number): Move<Key | SharedKey>[] {
    const { blinkEvery, gagEvery, gags } = this.habits;
    const due: Move<Key | SharedKey>[] = [];
    if (now > this.nextAt.twitch) {
      due.push(twitchEar<Key>(this.random() < 0.5 ? 'earL' : 'earR'));
      this.nextAt.twitch = now + this.between(TWITCH_EVERY);
    }
    if (blinkEvery && now > this.nextAt.blink) {
      due.push(blinkOnce<Key>());
      this.nextAt.blink = now + this.between(blinkEvery);
    }
    if (now > this.nextAt.gag) {
      due.push(gags[this.gagTurn % gags.length]);
      this.gagTurn += 1;
      this.nextAt.gag = now + this.between(gagEvery);
    }
    return due;
  }

  private between([min, max]: readonly [number, number]): number {
    return min + (max - min) * this.random();
  }
}

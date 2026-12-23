import { ramp } from './geometry';
import { HabitClock, type RandomSource } from './habit-clock';
import type { Move } from './move';
import { Patience } from './patience';
import type { Layer, MascotOpening, Pose, SharedKey } from './pose';
import { placeOnStage } from './stage-placement';
import { Timeline } from './timeline';

export interface Actor {
  open: (opening: MascotOpening) => void;
  touch: () => void;
  tick: (seconds: number) => void;
  readonly isMoving: boolean;
}

export type CreateActor = (stage: HTMLElement, art: SVGElement, random?: RandomSource) => Actor;

const SETTLE_SECONDS = 1.2;
const TRAIL_CATCH_UP = 8;
const TRAIL_REST = 0.004;

export class MascotActor<Key extends string> implements Actor {
  private readonly timeline: Timeline<Key | SharedKey>;
  private readonly layers: Layer<Key | SharedKey>[];
  private readonly habits: HabitClock<Key>;
  private readonly flexGrains: [Key | SharedKey, number][];
  private busyUntil = 0;
  private readonly patience?: Patience;
  private trailing = 0;

  constructor(
    private readonly stage: HTMLElement,
    private readonly art: SVGElement,
    private readonly pose: Pose<Key | SharedKey>,
    random: RandomSource = Math.random,
  ) {
    this.timeline = new Timeline(pose.rest);
    this.layers = pose.assemble(art);
    if (pose.touch.annoyed) this.patience = new Patience(pose.touch.annoyed);
    this.habits = new HabitClock<Key>(pose.habits, random);
    this.flexGrains = Object.keys(pose.flex).map((key) => {
      const flexKey = key as Key | SharedKey;
      return [flexKey, pose.flex[flexKey]?.grain ?? 1];
    });
    this.draw();
  }

  get isMoving(): boolean {
    return this.timeline.isMoving || this.isBusy;
  }

  open(opening: MascotOpening): void {
    const move = this.pose.openings[opening];
    if (!move) return;
    this.perform(move);
    this.habits.restUntil(this.busyUntil);
    this.draw();
  }

  touch(): void {
    const { move, annoyed } = this.pose.touch;
    if (annoyed && this.patience?.runsOutOn(this.timeline.now)) {
      this.perform(annoyed.move);
      return;
    }
    if (!this.isBusy) this.perform(move);
  }

  perform(move: Move<Key | SharedKey>): void {
    this.timeline.play(move);
    if (move.busyFor) this.busyUntil = this.timeline.now + move.busyFor;
  }

  tick(seconds: number): void {
    this.timeline.advance(seconds);
    this.dragTrail(seconds);
    if (!this.isBusy)
      this.habits.takeDueMoves(this.timeline.now).forEach((move) => this.perform(move));
    this.draw();
  }

  private get isBusy(): boolean {
    return this.timeline.now < this.busyUntil;
  }

  private dragTrail(seconds: number): void {
    const { trail } = this.pose;
    if (!trail) return;
    const { values } = this.timeline;
    const leader = values[trail.leader];
    this.trailing += (leader - this.trailing) * Math.min(1, seconds * TRAIL_CATCH_UP);
    if (Math.abs(leader - this.trailing) < TRAIL_REST) this.trailing = leader;
    values[trail.follower] = (this.trailing - leader) * trail.strength;
  }

  private draw(): void {
    const params = { ...this.timeline.values };
    placeOnStage(this.stage, this.art, params);
    this.pose.sway(params, this.timeline.now, ramp(0, SETTLE_SECONDS, this.timeline.now));
    for (const [key, grain] of this.flexGrains) {
      params[key] = Math.round(params[key] / grain) * grain;
    }
    for (const layer of this.layers) layer.draw(params);
  }
}

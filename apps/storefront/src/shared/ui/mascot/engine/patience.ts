export interface PatienceLimit {
  touches: number;
  withinSeconds: number;
}

export class Patience {
  private touchesInARow = 0;
  private lastTouchAt = -Infinity;

  constructor(private readonly limit: PatienceLimit) {}

  runsOutOn(now: number): boolean {
    const isInARow = now - this.lastTouchAt < this.limit.withinSeconds;
    this.touchesInARow = isInARow ? this.touchesInARow + 1 : 1;
    this.lastTouchAt = now;
    if (this.touchesInARow < this.limit.touches) return false;
    this.touchesInARow = 0;
    return true;
  }
}

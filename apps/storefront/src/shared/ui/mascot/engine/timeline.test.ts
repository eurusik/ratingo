import { createMove } from './move';
import { Timeline } from './timeline';

const REST = { head: 0, blink: 0 };
const nod = createMove<'head' | 'blink'>([
  [0, 'head', 10, 0.5, 'line'],
  [0.5, 'head', 0, 0.5, 'line'],
]);

describe('Timeline', () => {
  it('carries a move through its steps and settles at the end', () => {
    const timeline = new Timeline(REST);
    timeline.play(nod);

    timeline.advance(0.25);
    expect(timeline.values.head).toBeCloseTo(5);
    timeline.advance(0.25);
    expect(timeline.values.head).toBeCloseTo(10);
    timeline.advance(0.5);
    expect(timeline.values.head).toBeCloseTo(0);
    expect(timeline.isMoving).toBe(false);
  });

  it('starts an interrupting move from the current position', () => {
    const timeline = new Timeline(REST);
    timeline.play(nod);
    timeline.advance(0.25);

    timeline.play(createMove<'head' | 'blink'>([[0, 'head', -5, 1, 'line']]));
    timeline.advance(0.01);

    expect(timeline.values.head).toBeCloseTo(4.9);
  });

  it('finishes a blink when the next move needs the eyelids only later', () => {
    const timeline = new Timeline({ head: 0, blink: 0 });
    timeline.play(
      createMove<'head' | 'blink'>([
        [0, 'blink', 1, 0.2],
        [0.3, 'blink', 0, 0.3],
      ]),
    );
    timeline.advance(0.1);

    timeline.play(createMove<'head' | 'blink'>([[2, 'blink', 1, 0.2]]));
    for (let frame = 0; frame < 60; frame += 1) timeline.advance(1 / 60);

    expect(timeline.values.blink).toBe(0);
  });

  it('keeps moves of other parts running', () => {
    const timeline = new Timeline(REST);
    timeline.play(nod);
    timeline.play(createMove<'head' | 'blink'>([[0, 'blink', 1, 0.2, 'line']]));

    timeline.advance(0.25);

    expect(timeline.values).toEqual({ head: 5, blink: 1 });
  });
});

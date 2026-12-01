import { EventEmitter } from 'node:events';

import { Interrupted } from '../application/ports';

import { Interruption } from './interrupt-handling';

const interruptionWith = () => {
  const happened: string[] = [];
  const interruption = new Interruption({
    announce: () => void happened.push('announce'),
    exitAtOnce: () => void happened.push('exit'),
  });
  return { interruption, happened };
};

describe('Interruption', () => {
  it('lets the work run on until someone interrupts', () => {
    const { interruption } = interruptionWith();

    expect(interruption.interrupted).toBe(false);
    expect(() => interruption.checkpoint()).not.toThrow();
  });

  it('only raises a flag and says so: the work stops itself at its next safe point', () => {
    const { interruption, happened } = interruptionWith();

    interruption.interrupt();

    expect(happened).toEqual(['announce']);
    expect(interruption.interrupted).toBe(true);
    expect(() => interruption.checkpoint()).toThrow(Interrupted);
  });

  it('leaves at once when asked a second time', () => {
    const { interruption, happened } = interruptionWith();

    interruption.interrupt();
    interruption.interrupt();

    expect(happened).toEqual(['announce', 'exit']);
  });

  it('tells whoever is waiting on something that can be cut short', () => {
    const { interruption } = interruptionWith();
    const told: string[] = [];
    interruption.whenInterrupted(() => void told.push('download'));
    const forget = interruption.whenInterrupted(() => void told.push('finished probe'));

    forget();
    interruption.interrupt();

    expect(told).toEqual(['download']);
  });

  it.each(['SIGINT', 'SIGTERM'])('treats %s as an interruption', (signal) => {
    const { interruption, happened } = interruptionWith();
    const signals = new EventEmitter();
    interruption.listenTo(signals);

    signals.emit(signal);

    expect(happened).toEqual(['announce']);
  });
});

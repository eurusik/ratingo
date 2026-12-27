import { getDictionary } from '@/shared/i18n';
import { cardStatus } from './up-next-status';
import { upNextItem } from './up-next-item.fixture';

const dict = getDictionary('uk');
const NOW = new Date(2026, 11, 11, 15, 0).getTime();

function airedOn(day: number) {
  return new Date(2026, 11, day, 21, 0).toISOString();
}

describe('cardStatus', () => {
  it.each([
    [11, 'Вийшла сьогодні'],
    [10, 'Учора'],
    [9, 'Позавчора'],
    [5, '6 днів тому'],
  ])('a new episode from Dec %i reads %s', (day, text) => {
    const item = upNextItem({ id: 'x', isNew: true, airDate: airedOn(day) });
    expect(cardStatus({ item }, NOW, dict, 'uk')).toEqual({ tone: 'new', text });
  });

  it.each([
    [1, 'Ще 1 серія'],
    [2, 'Ще 2 серії'],
    [7, 'Ще 7 серій'],
  ])('a planned episode with %i aired reads %s', (remainingAired, text) => {
    const item = upNextItem({ id: 'x', remainingAired });
    expect(cardStatus({ item }, NOW, dict, 'uk')).toEqual({ tone: 'default', text });
  });

  it('says the user caught up while the card is locked', () => {
    const item = upNextItem({ id: 'x', remainingAired: 1, isNew: true });
    const state = {
      phase: 'locked',
      item,
      index: 0,
      outcome: 'caughtUp',
      isTimeUp: false,
      canReveal: false,
    } as const;
    expect(cardStatus({ item, state }, NOW, dict, 'uk')).toEqual({
      tone: 'done',
      text: 'Усе переглянуто',
    });
  });

  it('names the finished season', () => {
    const item = upNextItem({ id: 'x', season: 4, isSeasonFinale: true });
    const state = { phase: 'rating', item, index: 0, outcome: 'seasonDoneRate' } as const;
    expect(cardStatus({ item, state }, NOW, dict, 'uk')).toEqual({
      tone: 'done',
      text: 'Сезон 4 завершено',
    });
  });

  it('keeps the episode status while a plain mark is locked', () => {
    const item = upNextItem({ id: 'x', remainingAired: 3 });
    const state = {
      phase: 'locked',
      item,
      index: 0,
      outcome: 'next',
      isTimeUp: false,
      canReveal: false,
    } as const;
    expect(cardStatus({ item, state }, NOW, dict, 'uk').text).toBe('Ще 3 серії');
  });

  it('names the viewing of a show watched again', () => {
    const rewatch = { viewingId: 'second', number: 2 };
    const item = upNextItem({ id: 'x', remainingAired: 4, rewatch });
    expect(cardStatus({ item }, NOW, dict, 'uk')).toEqual({
      tone: 'default',
      text: '2-й перегляд',
    });
  });
});

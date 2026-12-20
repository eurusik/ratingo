import { cn } from '@ratingo/web-core/lib';
import {
  DETAILS_HERO_TITLE,
  TABLET_LONG_TITLE_CHARS,
  detailsHeroTitleClass,
  isTabletLongTitle,
} from './details-hero-layout';

describe('isTabletLongTitle', () => {
  it('keeps titles up to the threshold at full size', () => {
    expect(isTabletLongTitle('Король Талси')).toBe(false);
    expect(isTabletLongTitle('Убивства в одній будівлі')).toBe(false);
    expect(isTabletLongTitle('а'.repeat(TABLET_LONG_TITLE_CHARS))).toBe(false);
  });

  it('marks titles past the threshold as long', () => {
    expect(isTabletLongTitle('а'.repeat(TABLET_LONG_TITLE_CHARS + 1))).toBe(true);
    expect(isTabletLongTitle('Пірати Карибського моря: Прокляття Чорної перлини')).toBe(true);
  });

  it('ignores surrounding spaces', () => {
    expect(isTabletLongTitle(`  ${'а'.repeat(TABLET_LONG_TITLE_CHARS)}  `)).toBe(false);
  });
});

describe('detailsHeroTitleClass', () => {
  it('keeps the usual sizes for short titles', () => {
    expect(detailsHeroTitleClass('Король Талси')).toBe(DETAILS_HERO_TITLE);
  });

  it('shrinks long titles on tablets only', () => {
    const long = detailsHeroTitleClass('Пірати Карибського моря: Прокляття Чорної перлини');

    expect(long).toContain('text-[30px]');
    expect(long).toContain('md:text-[40px]');
    expect(long).toContain('lg:text-[52px]');
  });
});

describe('title classes merged with layout classes', () => {
  it('keep the tight line height', () => {
    for (const title of ['Король Талси', 'Пірати Карибського моря: Прокляття Чорної перлини']) {
      expect(cn(detailsHeroTitleClass(title), 'relative')).toContain('leading-[1.05]');
    }
  });
});

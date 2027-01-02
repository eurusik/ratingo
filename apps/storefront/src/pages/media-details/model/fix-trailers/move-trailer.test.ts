import type { ModeratedTrailer, TitleTrailers } from '@/shared/api';
import { moveTrailer, putTrailerBack } from './move-trailer';

const trailer = (key: string) =>
  ({ key, name: key, language: 'uk', headSeq: 0 }) as ModeratedTrailer;
const trailers: TitleTrailers = {
  shown: [trailer('a'), trailer('b')],
  hidden: [trailer('c')],
  limit: 6,
  originalLanguage: 'en',
  blockedLanguages: ['ru'],
};
const keysOf = ({ shown, hidden }: TitleTrailers) => ({
  shown: shown.map(({ key }) => key),
  hidden: hidden.map(({ key }) => key),
});

describe('moveTrailer', () => {
  it('hides and shows', () => {
    expect(keysOf(moveTrailer(trailers, 'a', 'hide'))).toEqual({
      shown: ['b'],
      hidden: ['c', 'a'],
    });
    expect(keysOf(moveTrailer(trailers, 'c', 'show'))).toEqual({
      shown: ['a', 'b', 'c'],
      hidden: [],
    });
  });

  it('keeps one row when the trailer is already there', () => {
    expect(keysOf(moveTrailer(trailers, 'c', 'hide'))).toEqual(keysOf(trailers));
  });

  it('leaves the list alone when the trailer is gone', () => {
    expect(moveTrailer(trailers, 'gone', 'hide')).toEqual(trailers);
  });
});

describe('putTrailerBack', () => {
  it('returns the trailer to the place it was taken from', () => {
    const switched = moveTrailer(trailers, 'a', 'hide');
    expect(keysOf(putTrailerBack(switched, trailers, 'a'))).toEqual(keysOf(trailers));
  });

  it('keeps what else was switched meanwhile', () => {
    const switched = moveTrailer(moveTrailer(trailers, 'a', 'hide'), 'c', 'show');
    expect(keysOf(putTrailerBack(switched, trailers, 'a'))).toEqual({
      shown: ['a', 'b', 'c'],
      hidden: [],
    });
  });
});

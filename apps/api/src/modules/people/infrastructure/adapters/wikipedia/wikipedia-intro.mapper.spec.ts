import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import {
  WIKI_BIOGRAPHY_LOOKUP,
  WIKI_NO_ARTICLE_REASON,
} from '@/modules/people/domain/ports/wiki-biography.port';

import {
  MAXLAG_ERROR,
  PIERCE_BROSNAN_ARTICLE_URL,
  PIERCE_BROSNAN_INTRO,
  PIERCE_BROSNAN_SITELINK,
  PIERCE_BROSNAN_SUMMARY,
} from './__fixtures__/wikimedia-responses.testing';
import { introLookupOf, ukwikiArticleOf } from './wikipedia-intro.mapper';

const article = { title: 'Пірс Броснан', articleUrl: PIERCE_BROSNAN_ARTICLE_URL };

describe('ukwikiArticleOf', () => {
  it('reads the ukwiki title and link of the entity', () => {
    expect(ukwikiArticleOf(PIERCE_BROSNAN_SITELINK)).toEqual({
      status: WIKI_BIOGRAPHY_LOOKUP.FOUND,
      article,
    });
  });

  it('follows a merged Wikidata id to the entity it redirects to', () => {
    expect(
      ukwikiArticleOf({ entities: { Q1: PIERCE_BROSNAN_SITELINK.entities!.Q81520 } }),
    ).toMatchObject({ status: WIKI_BIOGRAPHY_LOOKUP.FOUND, article });
  });

  it('ignores a sitelink that does not point to Ukrainian Wikipedia', () => {
    expect(
      ukwikiArticleOf({
        entities: {
          Q1: { sitelinks: { ukwiki: { title: 'X', url: 'http://evil.example/wiki/X' } } },
        },
      }),
    ).toEqual({
      status: WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE,
      reason: WIKI_NO_ARTICLE_REASON.NO_SITELINK,
    });
  });

  it('treats an answer without entities as an error', () => {
    expect(() => ukwikiArticleOf({})).toThrow(ExternalApiException);
    expect(() => ukwikiArticleOf(MAXLAG_ERROR)).toThrow('Wikidata: maxlag');
  });
});

describe('introLookupOf', () => {
  it('drops stress marks and keeps the article link', () => {
    expect(introLookupOf(PIERCE_BROSNAN_SUMMARY, article)).toEqual({
      status: WIKI_BIOGRAPHY_LOOKUP.FOUND,
      intro: PIERCE_BROSNAN_INTRO,
      articleUrl: PIERCE_BROSNAN_ARTICLE_URL,
    });
  });

  it('links the article Wikidata named when the summary has no usable link', () => {
    expect(
      introLookupOf({ ...PIERCE_BROSNAN_SUMMARY, content_urls: undefined }, article),
    ).toMatchObject({ articleUrl: PIERCE_BROSNAN_ARTICLE_URL });
  });

  it.each([undefined, '', '   ́ '])('reports an empty intro for %p', (extract) => {
    expect(introLookupOf({ ...PIERCE_BROSNAN_SUMMARY, extract }, article)).toEqual({
      status: WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE,
      reason: WIKI_NO_ARTICLE_REASON.EMPTY_INTRO,
    });
  });
});

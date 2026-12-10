import { HttpStatus } from '@nestjs/common';

import { ExternalApiException } from '@/common/exceptions/external-api.exception';
import { WIKIMEDIA_USER_AGENT } from '@/config/wikimedia.config';
import { WikiLookupDeadlineError } from '@/modules/people/domain/errors/wiki-lookup-deadline.error';
import {
  WIKI_BIOGRAPHY_LOOKUP,
  WIKI_NO_ARTICLE_REASON,
} from '@/modules/people/domain/ports/wiki-biography.port';
import { PERSON_FETCH_MODE, type PersonFetchMode } from '@/modules/shared/contracts';

import {
  DISAMBIGUATION_SUMMARY,
  MAXLAG_ERROR,
  MISSING_ENTITY,
  NO_SUCH_ENTITY_ERROR,
  NO_UKWIKI_SITELINK,
  PIERCE_BROSNAN_ARTICLE_URL,
  PIERCE_BROSNAN_INTRO,
  PIERCE_BROSNAN_SITELINK,
  PIERCE_BROSNAN_SUMMARY,
  PIERCE_BROSNAN_WIKIDATA_ID,
  SUMMARY_NOT_FOUND_BODY,
} from './__fixtures__/wikimedia-responses.testing';
import { WikipediaBiographyAdapter } from './wikipedia-biography.adapter';

const jsonResponse = (body: unknown, status: number = HttpStatus.OK): Response =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  });

describe('WikipediaBiographyAdapter', () => {
  let fetchMock: jest.SpiedFunction<typeof fetch>;
  const NOW = new Date('2026-12-10T12:00:00.000Z');
  const adapter = new WikipediaBiographyAdapter({ now: () => NOW });

  const requestedUrls = () => fetchMock.mock.calls.map(([url]) => decodeURI(url as string));

  const lookUp = (mode: PersonFetchMode = PERSON_FETCH_MODE.INTERACTIVE) =>
    adapter.findUkrainianIntro(PIERCE_BROSNAN_WIKIDATA_ID, { mode, deadline: null });

  const lookUpBy = (deadline: Date) =>
    adapter.findUkrainianIntro(PIERCE_BROSNAN_WIKIDATA_ID, {
      mode: PERSON_FETCH_MODE.INTERACTIVE,
      deadline,
    });

  const hangUntilAborted = (_url: unknown, init?: RequestInit): Promise<Response> =>
    new Promise((_resolve, reject) => {
      init?.signal?.addEventListener('abort', () => {
        reject(Object.assign(new Error('aborted'), { name: 'AbortError' }));
      });
    });

  beforeEach(() => {
    fetchMock = jest.spyOn(global, 'fetch');
  });

  afterEach(() => {
    fetchMock.mockRestore();
  });

  it('finds the ukwiki article through Wikidata and returns its plain intro', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SITELINK))
      .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SUMMARY));

    await expect(lookUp(PERSON_FETCH_MODE.BACKGROUND)).resolves.toEqual({
      status: WIKI_BIOGRAPHY_LOOKUP.FOUND,
      intro: PIERCE_BROSNAN_INTRO,
      articleUrl: PIERCE_BROSNAN_ARTICLE_URL,
    });
    expect(requestedUrls()).toEqual([
      'https://www.wikidata.org/w/api.php?action=wbgetentities&ids=Q81520&props=sitelinks%2Furls&sitefilter=ukwiki&format=json',
      'https://uk.wikipedia.org/api/rest_v1/page/summary/Пірс_Броснан',
    ]);
  });

  it('identifies itself with a generic User-Agent', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SITELINK))
      .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SUMMARY));

    await lookUp();

    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.headers).toMatchObject({ 'User-Agent': WIKIMEDIA_USER_AGENT });
    }
    expect(WIKIMEDIA_USER_AGENT).not.toMatch(/@/);
  });

  it.each([
    ['a Wikidata id that does not exist', MISSING_ENTITY, WIKI_NO_ARTICLE_REASON.NO_ENTITY],
    ['an id Wikidata rejects', NO_SUCH_ENTITY_ERROR, WIKI_NO_ARTICLE_REASON.NO_ENTITY],
    ['a person without a ukwiki article', NO_UKWIKI_SITELINK, WIKI_NO_ARTICLE_REASON.NO_SITELINK],
  ])('reports no article for %s without asking Wikipedia', async (_case, response, reason) => {
    fetchMock.mockResolvedValueOnce(jsonResponse(response));

    await expect(lookUp()).resolves.toEqual({ status: WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE, reason });
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('reports a missing article when the ukwiki summary is a 404', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SITELINK))
      .mockResolvedValueOnce(jsonResponse(SUMMARY_NOT_FOUND_BODY, HttpStatus.NOT_FOUND));

    await expect(lookUp()).resolves.toEqual({
      status: WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE,
      reason: WIKI_NO_ARTICLE_REASON.ARTICLE_MISSING,
    });
  });

  it('never takes a disambiguation page as a biography', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SITELINK))
      .mockResolvedValueOnce(jsonResponse(DISAMBIGUATION_SUMMARY));

    await expect(lookUp()).resolves.toEqual({
      status: WIKI_BIOGRAPHY_LOOKUP.NO_ARTICLE,
      reason: WIKI_NO_ARTICLE_REASON.NOT_AN_ARTICLE,
    });
  });

  it('throws on a Wikidata server error instead of reporting no article', async () => {
    fetchMock.mockResolvedValueOnce(
      jsonResponse({ error: 'unavailable' }, HttpStatus.SERVICE_UNAVAILABLE),
    );

    const error = await lookUp().catch((caught: unknown) => caught);

    expect(error).toBeInstanceOf(ExternalApiException);
    expect((error as ExternalApiException).upstreamStatus).toBe(HttpStatus.SERVICE_UNAVAILABLE);
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('throws on a Wikidata API error other than an unknown id', async () => {
    fetchMock.mockResolvedValueOnce(jsonResponse(MAXLAG_ERROR));

    await expect(lookUp()).rejects.toBeInstanceOf(ExternalApiException);
  });

  it('throws when the ukwiki summary request fails', async () => {
    fetchMock
      .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SITELINK))
      .mockRejectedValueOnce(new TypeError('fetch failed'));

    await expect(lookUp()).rejects.toThrow('Wikimedia: fetch failed');
  });

  describe('with a deadline', () => {
    it('asks nothing once the deadline has passed', async () => {
      await expect(lookUpBy(new Date(NOW.getTime() - 1))).rejects.toBeInstanceOf(
        WikiLookupDeadlineError,
      );
      expect(fetchMock).not.toHaveBeenCalled();
    });

    it('gives up a slow call when the deadline comes', async () => {
      fetchMock.mockImplementation(hangUntilAborted);
      const startedMs = performance.now();

      await expect(lookUpBy(new Date(NOW.getTime() + 50))).rejects.toBeInstanceOf(
        WikiLookupDeadlineError,
      );
      expect(performance.now() - startedMs).toBeLessThan(1_000);
      expect(fetchMock).toHaveBeenCalledTimes(1);
    });

    it('still finds the intro when Wikimedia answers in time', async () => {
      fetchMock
        .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SITELINK))
        .mockResolvedValueOnce(jsonResponse(PIERCE_BROSNAN_SUMMARY));

      await expect(lookUpBy(new Date(NOW.getTime() + 1_500))).resolves.toMatchObject({
        status: WIKI_BIOGRAPHY_LOOKUP.FOUND,
        intro: PIERCE_BROSNAN_INTRO,
      });
    });
  });
});

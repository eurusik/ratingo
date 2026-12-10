import { type WikidataEntitiesResponse, type WikipediaSummaryResponse } from '../wikimedia.types';

export const PIERCE_BROSNAN_WIKIDATA_ID = 'Q81520';

export const PIERCE_BROSNAN_ARTICLE_URL =
  'https://uk.wikipedia.org/wiki/%D0%9F%D1%96%D1%80%D1%81_%D0%91%D1%80%D0%BE%D1%81%D0%BD%D0%B0%D0%BD';

export const PIERCE_BROSNAN_SITELINK: WikidataEntitiesResponse = {
  entities: {
    Q81520: {
      id: 'Q81520',
      sitelinks: {
        ukwiki: {
          site: 'ukwiki',
          title: 'Пірс Броснан',
          url: PIERCE_BROSNAN_ARTICLE_URL,
        },
      },
    },
  },
};

export const PIERCE_BROSNAN_SUMMARY: WikipediaSummaryResponse = {
  type: 'standard',
  title: 'Пірс Броснан',
  lang: 'uk',
  extract:
    'Пірс Бро́снан — ірландський актор та продюсер. Найбільш відомий за роллю Джеймса Бонда у чотирьох стрічках цієї серії: «Золоте око» (1995), «Завтра не помре ніколи» (1997), «І цілого світу замало» (1999) та «Помри, але не зараз» (2002).',
  content_urls: { desktop: { page: PIERCE_BROSNAN_ARTICLE_URL } },
};

export const PIERCE_BROSNAN_INTRO =
  'Пірс Броснан — ірландський актор та продюсер. Найбільш відомий за роллю Джеймса Бонда у чотирьох стрічках цієї серії: «Золоте око» (1995), «Завтра не помре ніколи» (1997), «І цілого світу замало» (1999) та «Помри, але не зараз» (2002).';

export const NO_UKWIKI_SITELINK: WikidataEntitiesResponse = {
  entities: { Q4115189: { id: 'Q4115189', sitelinks: {} } },
};

export const MISSING_ENTITY: WikidataEntitiesResponse = {
  entities: { Q999999999: { id: 'Q999999999', missing: '' } },
};

export const NO_SUCH_ENTITY_ERROR: WikidataEntitiesResponse = {
  error: { code: 'no-such-entity', info: 'Could not find an entity with the ID "Q0".' },
};

export const MAXLAG_ERROR: WikidataEntitiesResponse = {
  error: { code: 'maxlag', info: 'Waiting for a database server: 6 seconds lagged.' },
};

export const DISAMBIGUATION_SUMMARY: WikipediaSummaryResponse = {
  type: 'disambiguation',
  title: 'Меркурій',
  lang: 'uk',
  extract: 'Меркурій може означати:',
  content_urls: {
    desktop: {
      page: 'https://uk.wikipedia.org/wiki/%D0%9C%D0%B5%D1%80%D0%BA%D1%83%D1%80%D1%96%D0%B9',
    },
  },
};

export const SUMMARY_NOT_FOUND_BODY = { status: 404, type: 'Internal error' };

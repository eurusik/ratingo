import http from 'k6/http';
import { check, fail } from 'k6';

const SITE_URL = (__ENV.SITE_URL ?? '').replace(/\/$/, '');
const API_URL = (__ENV.API_URL ?? '').replace(/\/$/, '');
const PROFILE = __ENV.PROFILE ?? 'smoke';
const RATE = Number(__ENV.RATE ?? 1);
const DURATION = __ENV.DURATION;
const TITLE_SAMPLE = Number(__ENV.TITLE_SAMPLE ?? 300);
const PEOPLE_SOURCE_TITLES = Number(__ENV.PEOPLE_SOURCE_TITLES ?? 60);
const P95_LIMIT_MS = Number(__ENV.P95_LIMIT_MS ?? 1500);
const MAX_VUS = Number(__ENV.MAX_VUS ?? 400);
const USER_AGENT =
  __ENV.USER_AGENT ??
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36';

const BREAKPOINT_STEPS = (__ENV.STEPS ?? '5,10,20,40,80,160').split(',').map(Number);
const STEP_HOLD = __ENV.STEP_HOLD ?? '3m';

const BROWSE_CATEGORIES = [
  'shows-trending',
  'shows-popular',
  'movies-trending',
  'movies-popular',
  'movies-now-playing',
  'movies-new-releases',
  'movies-digital',
];

const SEARCH_QUERIES = [
  'дюна',
  'відьмак',
  'гра престолів',
  'breaking bad',
  'інтерстеллар',
  'офіс',
  'аватар',
  'шерлок',
  'the bear',
  'месники',
  'ведмідь',
  'чорне дзеркало',
];

const MIXES = {
  default: { home: 8, browse: 5, calendar: 3, title: 32, cast: 10, person: 30, search: 12 },
  longtail: { title: 30, cast: 20, person: 50 },
};

const arrival = (stages, startRate) => ({
  executor: 'ramping-arrival-rate',
  startRate,
  timeUnit: '1s',
  preAllocatedVUs: Math.min(50, MAX_VUS),
  maxVUs: MAX_VUS,
  stages,
});

const constant = (rate, duration) => ({
  executor: 'constant-arrival-rate',
  rate,
  timeUnit: '1s',
  duration,
  preAllocatedVUs: Math.min(Math.max(5, rate * 2), MAX_VUS),
  maxVUs: MAX_VUS,
});

function scenarioFor(profile) {
  switch (profile) {
    case 'smoke':
      return constant(1, DURATION ?? '2m');
    case 'average':
      return constant(RATE, DURATION ?? '10m');
    case 'breakpoint':
      return arrival(
        BREAKPOINT_STEPS.flatMap((target) => [
          { target, duration: '30s' },
          { target, duration: STEP_HOLD },
        ]),
        BREAKPOINT_STEPS[0],
      );
    case 'spike':
      return arrival(
        [
          { target: RATE, duration: '10s' },
          { target: RATE, duration: DURATION ?? '3m' },
          { target: 1, duration: '10s' },
          { target: 1, duration: '3m' },
        ],
        1,
      );
    case 'soak':
      return constant(RATE, DURATION ?? '45m');
    default:
      throw new Error(`Unknown PROFILE ${profile}`);
  }
}

const abortThresholds = {
  [`http_req_failed{scenario:${PROFILE}}`]: [
    { threshold: 'rate<0.01', abortOnFail: true, delayAbortEval: '30s' },
  ],
  [`http_req_duration{scenario:${PROFILE}}`]: [
    { threshold: `p(95)<${P95_LIMIT_MS}`, abortOnFail: true, delayAbortEval: '30s' },
  ],
};

export const options = {
  scenarios: { [PROFILE]: scenarioFor(PROFILE) },
  thresholds: {
    ...abortThresholds,
    'http_req_duration{page:title}': ['p(95)>=0'],
    'http_req_duration{page:cast}': ['p(95)>=0'],
    'http_req_duration{page:person}': ['p(95)>=0'],
    'http_req_duration{page:home}': ['p(95)>=0'],
    'http_req_duration{page:browse}': ['p(95)>=0'],
    'http_req_duration{page:calendar}': ['p(95)>=0'],
    'http_req_duration{page:search}': ['p(95)>=0'],
  },
  summaryTrendStats: ['avg', 'p(50)', 'p(95)', 'p(99)', 'max'],
  setupTimeout: '5m',
  discardResponseBodies: true,
  userAgent: USER_AGENT,
};

const pageHeaders = {
  accept: 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
  'accept-language': 'uk-UA,uk;q=0.9,en;q=0.8',
  'accept-encoding': 'gzip, br',
};

const apiHeaders = {
  accept: 'application/json',
  'accept-language': 'uk-UA,uk;q=0.9',
  'accept-encoding': 'gzip, br',
};

const pick = (items) => items[Math.floor(Math.random() * items.length)];

function shuffle(items) {
  const copy = items.slice();
  for (let index = copy.length - 1; index > 0; index -= 1) {
    const other = Math.floor(Math.random() * (index + 1));
    [copy[index], copy[other]] = [copy[other], copy[index]];
  }
  return copy;
}

function getJson(url) {
  const response = http.get(url, {
    headers: apiHeaders,
    responseType: 'text',
    tags: { page: 'setup' },
  });
  if (response.status !== 200) {
    return null;
  }
  return response.json('data');
}

export function setup() {
  if (!SITE_URL || !API_URL) {
    fail('Set SITE_URL (storefront) and API_URL (api origin)');
  }
  const titles = ['movies', 'shows'].flatMap((kind) => {
    const data = getJson(`${API_URL}/api/catalog/sitemap/${kind}`);
    if (!data) {
      fail(`Cannot read ${kind} sitemap from ${API_URL}`);
    }
    return data.items.map((item) => ({ kind, slug: item.slug }));
  });
  const sample = shuffle(titles).slice(0, TITLE_SAMPLE);
  const people = new Map();
  for (const title of sample.slice(0, PEOPLE_SOURCE_TITLES)) {
    const detail = getJson(
      `${API_URL}/api/catalog/${title.kind}/${encodeURIComponent(title.slug)}`,
    );
    for (const credit of detail?.credits?.cast ?? []) {
      if (credit.tmdbId) {
        people.set(
          credit.tmdbId,
          credit.slug ? `${credit.tmdbId}-${credit.slug}` : `${credit.tmdbId}`,
        );
      }
    }
  }
  if (sample.length === 0) {
    fail('Sitemap returned no titles');
  }
  console.log(
    `setup: ${titles.length} titles in sitemap, ${sample.length} sampled, ${people.size} people`,
  );
  return { titles: sample, people: Array.from(people.values()) };
}

function weightedPage(mix) {
  const entries = Object.entries(mix);
  const total = entries.reduce((sum, [, weight]) => sum + weight, 0);
  let roll = Math.random() * total;
  for (const [page, weight] of entries) {
    roll -= weight;
    if (roll < 0) {
      return page;
    }
  }
  return entries[0][0];
}

function requestFor(page, data) {
  const title = pick(data.titles);
  switch (page) {
    case 'home':
      return { url: `${SITE_URL}/`, headers: pageHeaders };
    case 'browse':
      return { url: `${SITE_URL}/browse/${pick(BROWSE_CATEGORIES)}`, headers: pageHeaders };
    case 'calendar':
      return { url: `${SITE_URL}/calendar`, headers: pageHeaders };
    case 'title':
      return { url: `${SITE_URL}/${title.kind}/${title.slug}`, headers: pageHeaders };
    case 'cast':
      return { url: `${SITE_URL}/${title.kind}/${title.slug}/cast`, headers: pageHeaders };
    case 'person':
      if (data.people.length === 0) {
        return {
          url: `${SITE_URL}/${title.kind}/${title.slug}`,
          headers: pageHeaders,
          page: 'title',
        };
      }
      return { url: `${SITE_URL}/people/${pick(data.people)}`, headers: pageHeaders };
    case 'search':
      return {
        url: `${API_URL}/api/catalog/search?query=${encodeURIComponent(pick(SEARCH_QUERIES))}`,
        headers: apiHeaders,
      };
    default:
      throw new Error(`Unknown page ${page}`);
  }
}

export default function browse(data) {
  const mix = MIXES[__ENV.MIX ?? (PROFILE === 'soak' ? 'longtail' : 'default')];
  const chosen = weightedPage(mix);
  const request = requestFor(chosen, data);
  const page = request.page ?? chosen;
  const response = http.get(request.url, {
    headers: request.headers,
    tags: { page, name: page },
    redirects: 2,
  });
  check(response, { [`${page} 2xx`]: (r) => r.status >= 200 && r.status < 300 }, { page });
}

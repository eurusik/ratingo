import { createServer } from 'node:http';

const port = Number(process.env.PORT ?? 8080);
const delayMs = Number(process.env.STUB_DELAY_MS ?? 150);
const counts = new Map();

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

const searchResults = (query) =>
  Array.from({ length: 5 }, (_, index) => ({
    id: 900000000 + index,
    media_type: index % 2 === 0 ? 'movie' : 'tv',
    title: `${query} ${index + 1}`,
    name: `${query} ${index + 1}`,
    release_date: '2020-01-01',
    first_air_date: '2020-01-01',
    poster_path: null,
    vote_average: 6.5,
    vote_count: 100,
    popularity: 10,
  }));

const person = (id) => ({
  id,
  name: `Load Test Person ${id}`,
  adult: false,
  biography: '',
  combined_credits: { cast: [], crew: [] },
  translations: { translations: [] },
  external_ids: {},
});

function route(url) {
  if (url.pathname.endsWith('/search/multi')) {
    const query = url.searchParams.get('query') ?? 'query';
    return {
      key: 'search/multi',
      status: 200,
      body: { page: 1, results: searchResults(query), total_pages: 1, total_results: 5 },
    };
  }
  const personMatch = url.pathname.match(/\/person\/(\d+)$/);
  if (personMatch) {
    return { key: 'person', status: 200, body: person(Number(personMatch[1])) };
  }
  return {
    key: 'other',
    status: 404,
    body: { success: false, status_code: 34, status_message: 'Not found in load-test stub' },
  };
}

const server = createServer(async (request, response) => {
  const url = new URL(request.url ?? '/', 'http://stub');
  if (url.pathname === '/__stats') {
    response.writeHead(200, { 'content-type': 'application/json' });
    response.end(JSON.stringify(Object.fromEntries(counts)));
    return;
  }
  if (url.pathname === '/health') {
    response.writeHead(200).end('ok');
    return;
  }
  const { key, status, body } = route(url);
  counts.set(key, (counts.get(key) ?? 0) + 1);
  await sleep(delayMs);
  response.writeHead(status, { 'content-type': 'application/json' });
  response.end(JSON.stringify(body));
});

server.listen(port, () => {
  console.log(`tmdb-stub listening on ${port}, delay ${delayMs} ms`);
});

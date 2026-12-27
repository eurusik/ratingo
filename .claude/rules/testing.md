---
paths:
  - "apps/api/src/**/*.spec.ts"
  - "apps/api/test/**"
  - "apps/storefront/**/*.test.{ts,tsx}"
  - "apps/ai/**/*.spec.ts"
  - "packages/**/*.test.{ts,tsx}"
---

# Tests

- A bug fix starts with a test that fails on the old code; run it before the fix to see it fail
- Test behavior through the public function, service or rendered UI, not private methods or the order of internal calls
- Cover the edges this product meets: `null` and undated values, partial or failed provider answers, repeated and parallel runs, movie and show with the same `tmdbId`, guest and signed-in viewer
- Fix time with a fake `CLOCK_PORT` or fake timers; never depend on today's date or the machine's time zone
- Domain rules also get a fast-check spec, `*.property.spec.ts`
- SQL behavior (locks, upserts, unique conflicts) is proven on Postgres in `apps/api/test/<area>/*.db.spec.ts` (`npm run test:db`, needs `REVIEWS_DATABASE_URL` and migrations applied); a mocked query builder proves nothing about SQL. A new area must be added to `testRegex` in `jest.db.config.js` and to `migrations` in `ci.yml`
- Shared builders and fakes live in `*.testing.ts` (API, agents) or `*.fixture.ts` (storefront)
- Storefront tests find elements by role and visible Ukrainian text, and mock `@/shared/api`, not `fetch`
- Never skip, focus or loosen a test to make it pass

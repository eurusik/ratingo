---
paths:
  - "apps/storefront/**"
---

# Storefront

## Structure
- FSD v2.1 layers in `src/`: `app`, `pages`, `widgets`, `features`, `entities`, `shared`; routes live in the root `app/`, and the root `pages/` holds only a README so Next doesn't route `src/pages`
- Import a slice only through its index file; a layer imports only layers below it
- Run `npm run lint:fsd --workspace=storefront` (Steiger, Node >= 22.18) after structural changes
- Read env only in `@/shared/config`; the one exception is the inline `process.env.NEXT_RUNTIME === 'nodejs'` checks in the root `instrumentation.ts`, which keep the OpenTelemetry SDK out of edge bundles
- Read the Next.js docs in `node_modules/next/dist/docs/` before using an API: this Next has breaking changes

## UI and i18n
- Tailwind 4 with `@ratingo/ui` (`@ratingo/ui/theme`, `/motion`), not `cinema-*` tokens
- Shared HTTP, auth, query and i18n helpers come from `@ratingo/web-core/*`; the app passes config in
- Dictionaries are `src/shared/i18n/locales/uk.json` and `en.json`: add every key to both; server code uses `getDictionary(locale)`
- API types come from `@ratingo/api-contract`

## Reference code
- User action with an instant result: `features/save-to-library` (mutation key, optimistic store write, broad invalidation)
- Query key factory: `entities/library/model/library-keys.ts`; request functions: `shared/api/library.ts`
- Thin route and page slice: `app/(shell)/calendar` with `pages/calendar`

## SSR memory
- On the server `gcTime` is `Infinity` (the default in `@ratingo/web-core/query`, with one `QueryClient` per request). Any finite value starts a timer that keeps the whole finished render in memory; this grew prod web from 1 GB to 6 GB. A query that sets its own `gcTime` writes `isServer ? Infinity : <ms>`
- ISR `initialData` needs `initialDataUpdatedAt`, otherwise the client treats stale data as fresh
- Keep `next.config` cache keys and ISR variants bounded: every distinct key is held in memory or on disk, and crawlers hit them all

## Time during a prerender
- Routes with `prefetch = 'partial'` are also prerendered on the server while a visitor is on the page. Reading the clock there (`new Date()`, `Date.now()`, a default `now` argument) stops the prerender and logs "encountered the unstable value". A server component loads its data, calls `await connection()` and only then reads the time
- Next reports only the first such read of a prerender, so after fixing one open the page on a freshly started server and look at the log again
- Telemetry and logs need the clock at any moment, so they run through `runOutsideRender` (`shared/telemetry`): Next takes span starts and its own `console` out of the render, but not span ends and not the `console` we replace

## Cache coherence
- After a mutation invalidate the broad list prefix, not only the item key
- Clear user-scoped caches on logout and when the user switches

## Crawlers
- Classify visitors only with `classifyVisitor` in `@/shared/visitor` (one marker list: `human`, `search`, `ai_search`, `ai_training`, `other_bot`); telemetry's `client_kind` label maps onto it and must keep its values (`human`, `bot`, `ai_crawler`)
- Server fetches that can make the API do work send the visitor (`getRequestVisitor` in `@/app/entrypoint`): the kind in `x-ratingo-visitor-kind` (not for humans) and the client address (`cf-connecting-ip` only: the first `x-forwarded-for` entry is written by the client) in `x-ratingo-client-ip`, both from `@ratingo/web-core/visitor`; the API trusts them only with `x-ratingo-internal` and limits interactive person syncs per address. Next keys the data cache by request headers, so such a fetch must skip it (`revalidateSeconds: 0`), or every address would get its own entry
- `proxy.ts` sets Cache-Control on `/people/:person` documents in production only: public with `s-maxage=300` (5 minutes, the same window as titles, because old JS chunks disappear on deploy) for people, search engines and AI search agents, `private, no-store` for the rest and for visitors with a `ratingo-locale` cookie. A page cannot set headers itself (headers leave before the data is known), so the header never depends on the page's content
- A page streams behind its skeleton, so its status is always 200 and `permanentRedirect` inside it is a redirect only in the browser. For every visitor except `human`, `proxy.ts` asks the API about `/movies/:slug` and `/shows/:slug` first and answers an old address with a real 308 (`@/app/title-redirects`)
- `htmlLimitedBots` in `next.config.ts` is Next's own list plus Googlebot: they get the title and canonical in `<head>`. Google reads only the first 2 MB of a page, and streamed metadata comes after all page data. Lists of thousands of rows go to client components packed (`packSeasons` in `entities/episode`)
- Client polling that makes the API sync (the person stub retry) stops when `isAutomatedBrowser()` is true; it looks only for crawler markers, so an unusual real browser that the server counts as `other_bot` still fills the page

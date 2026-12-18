# Load test results

## 2026-12-18: first baseline

Code: `main` at release v2.20 (`7f2c7f6`). Data: production copy restored the same day (944 MB, 39,574 titles, 78,690 people). One replica each of storefront and api, Postgres capped at 1.5 GB like production. TMDB stubbed at 150 ms. k6 inside the bench over the private network, browser User-Agent, `accept-encoding: gzip, br`.

| Run                                            | Rate (views/s)             | Views  | Failures | p50    | p95              | p99    | storefront CPU    | api CPU    | Postgres CPU |
| ---------------------------------------------- | -------------------------- | ------ | -------- | ------ | ---------------- | ------ | ----------------- | ---------- | ------------ |
| smoke, 2 min                                   | 1                          | 121    | 0        | 114 ms | 256 ms           | 377 ms |                   |            |              |
| average, 5 min                                 | 2                          | 601    | 0        | 74 ms  | 238 ms           | 261 ms | 0.12              | 0.04       | 0.02         |
| breakpoint 5→40                                | 5, 10, 20, then ramp to 40 | 10,426 | 0        | 55 ms  | 1.61 s (aborted) | 2.85 s | 0.23 → 0.77 → 1.1 | up to 0.14 | up to 0.12   |
| constant, 3 min                                | 25                         | 4,501  | 0        | 72 ms  | 425 ms           | 780 ms | 1.04              | 0.16       | 0.11         |
| constant, 3 min                                | 30                         | 5,400  | 0        | 94 ms  | 764 ms           | 1.23 s | 0.97 (pinned)     | 0.14       | 0.14         |
| spike to 30 in 10 s, 3 min, then 3 min at 1    | 30                         | 5,881  | 0        | 102 ms | 895 ms           | 1.56 s | ~1.0              |            |              |
| soak, long tail (people, cast, titles), 30 min | 15                         | 27,001 | 0        | 41 ms  | 194 ms           | 261 ms | 0.63              | 0.13       | 0.08         |

The breakpoint run aborted on its p95 guard (1.5 s) while ramping from 20 to 40 views/s. Spike dropped 8 iterations while k6 added virtual users; recovery after the spike was immediate.

### Bottleneck: the storefront Node process

- storefront CPU climbs to about one core (1.0–1.1 of the 4 vCPU allowed) at 25–30 views/s and stays there: a Next.js standalone server is one Node process with one event loop.
- At the same moments api uses 0.14–0.16 core and Postgres at most 0.14; the api logged no slow requests.
- Search goes straight to the api and stays flat at every load (p95 184–186 ms, 150 ms of which is the stub), while storefront pages go from 120 ms to 760 ms p95. The api answers fast; requests wait inside the storefront.
- In k6, time to first byte stays low (p95 about 170 ms) while receiving the body grows (p95 1.5 s at the abort): the shell streams early and the rendered parts queue behind other renders.

So the limit is SSR rendering on one storefront process: comfortable up to about 25 views/s, saturated at 30, degrading past 30–35. About 35–40 ms of CPU per page view.

Memory: storefront grows with the number of distinct pages it has rendered (in-memory cache, `isrFlushToDisk: false`) from about 300 MB idle to a plateau near 1 GB during the 30-minute long-tail soak, and stays near 800 MB after load drops. api stays at 250–290 MB.

### Cost per traffic

- CPU across storefront, api and Postgres is about 0.05 core per sustained view/s, which is about $1/month per view/s.
- Compressed HTML is about 34 KB per view, which is about 88 GB/month per sustained view/s, or $4.4/month egress.
- About 80% of the traffic cost is egress, not CPU.
- 1000 people online is about 25–30 views/s at peak. One storefront replica is right at its limit there, so a second replica is needed for headroom.
- On a normal daily curve (average about 30% of peak, about 8–9 views/s), that adds roughly $50/month to today's bill, about $80/month in total.
- At a sustained 25–30 views/s around the clock it would be about $150–180/month, egress included.

### Ideas to test next

1. Two storefront replicas: expect about double the views/s before saturation; measure the memory cost per replica.
2. Profile a page render (title, person, home) to cut the 35–40 ms CPU per view.
3. Raise the Cloudflare HTML hit ratio (16% today) for the most visited pages.

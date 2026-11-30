---
paths:
  - "packages/web-core/**"
  - "packages/ui/**"
---

# Web Packages

- No `next` / `next/*` imports, no `@/` aliases, no `process.env` — the app passes config in (lint-enforced)
- Packages never import from apps
- `web-core` entries: `@ratingo/web-core/{api,auth,query,i18n,lib}`; `ui` entries include `@ratingo/ui/theme`, `/motion` and `/brand`
- A change here affects `storefront`, `web-client` and `selfhost-setup`: check them

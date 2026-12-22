# selfhost-setup

The first-run setup page of the all-in-one image: a small React app (Vite, HeroUI, `@ratingo/ui` tokens and brand icon) built to static files that the launcher in `apps/selfhost` serves until the real site starts.

- `src/app` mounts the page and picks the dictionary (`uk`, or `en` when the browser isn't Ukrainian).
- `src/pages/setup` has the form, the «Запускаємо Ratingo» status and the polling of `/setup/status`.
- `src/shared/api` is the contract with the launcher: `GET /setup/status` and `POST /setup`. Field and problem names must match `apps/selfhost/src/domain/setup-form.ts`.
- `src/shared/i18n/locales` holds `uk.json` and `en.json`; a test keeps their keys equal.

The launcher validates everything; the page only requires the three main fields and shows the problem the launcher names next to the field it belongs to.

```
npm run dev --workspace=selfhost-setup    # proxies /setup to a launcher on localhost:8080
npm run build --workspace=selfhost-setup  # dist/, served under /setup-assets/
```

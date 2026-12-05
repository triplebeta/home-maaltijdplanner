# home-maaltijdplanner

Meal planner PWA for a two-person household. Each day shows a varied stack of dinner proposals that both members swipe through until they match,
and the app tracks missing groceries, estimated cost and an emergency stock that must cover three days
without power or running water.

## Structure

```
apps/api   TypeScript API (Azure Functions v4 adapter + plain Node dev server)
  src/planning         meals, day plans, swiping and matching, "we eat something else", application service
  src/emergencyStock   stock items, emergency meals, coverage calculation
  src/shopping         shopping list per store
  src/notifications    web push and reminders
  src/receipts         port for supermarket receipts (Albert Heijn), not implemented yet
  src/household        maps the signed-in Entra ID account to a household member
  src/persistence      state repository port; JSON file (dev) and Azure Blob (production) adapters
  src/http             framework-agnostic router with input validation
  src/functions        Azure Functions entry point
apps/web   React PWA (Vite), mobile first, Dutch UI
```

## Local development

```
npm install
npm run dev:api   # http://localhost:7071/api, state in apps/api/.data/state.json
npm run dev:web   # http://localhost:5173, proxies /api
npm test
```

In development the signed-in member is chosen with the selector in the top bar (`x-dev-member` header,
only honoured when `DEV_AUTH=true`).

## Deployment (Azure Static Web Apps)

See [docs/deployment.md](docs/deployment.md) for the one-time Azure setup; `infra/main.bicep` creates the resources.

Static Web Apps managed functions only support HTTP triggers, so the daily reminder is an HTTP endpoint
meant to be called by a scheduler (for example a GitHub Actions cron) with the `x-job-secret` header.

## Known gaps

- Prices are rough estimates; no live supermarket prices or offers yet.
- The Azure Blob adapter and the push delivery have not been exercised against real services.
- Receipts import is not implemented yet.
- The app does not generate menus itself. A weekly planning job reads `GET /api/jobs/state` and posts the new week to `POST /api/jobs/week` (both require the `x-job-secret` header); the first week comes from `apps/api/src/seed/seed.json`.

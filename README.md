# home-maaltijdplanner

Meal planner PWA for a two-person household. Each day shows three dinner options; both members vote,
and the app tracks missing groceries, estimated cost and an emergency stock that must cover three days
without power or running water.

## Structure

```
apps/api   TypeScript API (Azure Functions v4 adapter + plain Node dev server)
  src/planning         meals, day plans, voting, "we eat something else", application service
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

Not deployed yet. Intended setup:

1. Create a Static Web App with app location `apps/web`, output `dist`, API location `apps/api`.
2. Restrict sign-in to your Entra ID tenant (custom `aad` provider on the Standard plan, or invite-only roles on Free).
3. Application settings:

| Setting | Purpose |
|---|---|
| `PLANNER_STORAGE_CONNECTION_STRING` | Storage account for the state blob |
| `MEMBER_EMAILS` | `jeroen=<sign-in name>,femke=<sign-in name>` |
| `VAPID_PUBLIC_KEY`, `VAPID_PRIVATE_KEY`, `VAPID_SUBJECT` | Web push keys (`npx web-push generate-vapid-keys`), subject is a `mailto:` address |
| `JOB_SECRET` | Shared secret for `POST /api/jobs/daily-reminder` |

Static Web Apps managed functions only support HTTP triggers, so the daily reminder is an HTTP endpoint
meant to be called by a scheduler (for example a GitHub Actions cron) with the `x-job-secret` header.

## Known gaps

- Prices are rough estimates; no live supermarket prices or offers yet.
- The Azure Blob adapter and the push delivery have not been exercised against real services.
- Receipts import and weekly plan generation are not part of the app yet; the plan comes from `apps/api/src/seed/seed.json`.

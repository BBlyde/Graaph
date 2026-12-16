# GRAAPH

Everything about All Advancements in one place  
The goal is to avoid looking at multiple resources when searching something about Aa  
Graaph is designed to provide a simple and an intuitive way to visualize various statistiques  

## Features

- **Home** — recent completions, global split counters/leaders for every period and wr history graph
- **Stats** — global AA rankings to display averages/fastest/counter/conversion stats for every period
- **Players** — player profiles with their individual stats and pb histories
- **Versus** — compare two players's stats for every period
- **Leaderboard** — every 1.16 aa leaderboard including coop runs

## Run locally

**Requirements:** Node.js 22.5 or newer and npm. The backend uses Node's built-in `node:sqlite` module.

1. Install dependencies:

   ```sh
   npm install
   ```

2. Start the backend in one terminal:

   ```sh
   npm run backend
   ```

3. Start the frontend in another terminal:

   ```sh
   npm run dev
   ```

Open the local URL printed by Vite. Its development server proxies API requests to the backend at `127.0.0.1:3001`. Check `http://127.0.0.1:3001/api/health` to see backend job status and whether the all-time snapshot is ready. Initial all-time data collection can take a while.

For backend data sources, refresh behavior, configuration, and production deployment, see the [backend documentation](backend/README.md).

## Available commands

| Command | Description |
| --- | --- |
| `npm run dev` | Start the Vite development server. |
| `npm run backend` | Start the API and ranking service. |
| `npm run build` | Build the frontend for production and prerender public rankings and completions from the live Graaph API. |
| `npm run preview` | Preview the production frontend build locally. |
| `npm test` | Run the Node.js test suite. |

The production build needs network access to the public Graaph API and
community leaderboard sheets to include current completion, leaderboard, and
statistics entries in the prerendered pages. It also prerenders profiles for
eligible players in the top ten solo leaderboard and adds them to the sitemap.
These HTML snapshots refresh on each build.

## Scheduled SEO refresh

The `Refresh SEO snapshots` GitHub Actions workflow triggers a production
Vercel deployment daily at 06:17 UTC, and can also be started manually.
Configure a Vercel Deploy Hook for the production branch, then save its URL as
the `VERCEL_DEPLOY_HOOK_URL` repository secret in GitHub Actions. Keep the hook
URL private; it can trigger deployments.

## Data notes

Graaph uses Paceman data and community-maintained leaderboard and runner-mapping sheets. Coverage depends on those sources; not every historical runner or run is guaranteed to be included, and upstream data may contain inaccuracies. See the [About page](src/views/AboutPage.vue) for feedback details.

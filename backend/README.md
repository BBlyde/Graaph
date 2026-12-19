# Graaph backend service

The backend serves the frontend API, including player rankings, Paceman data,
and Minecraft profile lookups. Its ranking service builds shared player
rankings from Paceman AA data and stores runner histories and snapshots in
SQLite. It requires Node.js 22.5 or newer for the built-in `node:sqlite` module.

## Local development

Run the backend and frontend in separate terminals:

```sh
npm run backend
npm run dev
```

The Vite development server proxies `/api` to the service on
`127.0.0.1:3001`. The first all-time refresh may take a while because it
merges Paceman's AA runner list with the public AA and Thunderless leaderboard
sheets, resolves identities using the runner mapping sheet, then paginates
through each runner's AA history.
Check `http://127.0.0.1:3001/api/health` for job status and snapshot readiness.

The Player Page also loads Paceman data through this backend:

- `/api/paceman/all-data?days=9999` returns the global AA export.
- `/api/paceman/player-runs?nickname=<name>` serves a completed local history
  from SQLite after syncing recent runs; if no complete local history exists,
  it resolves the player and retrieves all history pages from Paceman.
- `/api/completions?limit=100` serves completion runs from the indexed local
  histories, newest first. Follow `nextCursor` with `beforeLastUpdated`,
  `beforeUuid`, and `beforeId` to load subsequent pages. The endpoint is
  available after the all-time history snapshot is ready.
- `/api/paceman/players?names=<name1,name2>` resolves current nicknames via
  Paceman `getPlayerInfo` in batches of up to 20. Unmatched names are returned
  without a current nickname.

Paceman responses are cached in backend memory for four minutes (one minute
for 24-hour exports), with concurrent identical requests shared between
visitors. The player-history cache is bounded to 25 entries. The frontend
caches responses for one minute in memory and IndexedDB. Paceman proxy
responses use `Cache-Control: no-store`, so the browser HTTP cache does not add
another freshness window.

## Cache and request logs

The browser console uses `[api:frontend]` for API calls and `[cache:frontend]`
for local-cache decisions, including memory and IndexedDB hits.

Backend output distinguishes `[cache:backend] HIT` from `MISS`,
`SHARE_IN_FLIGHT`, and `STORE`. Paceman requests are not logged individually;
rate-limit retries still produce `[upstream:paceman] RETRY` messages. Minecraft
requests log their upstream calls and responses. Ranking requests log
`[snapshot:sqlite] HIT` or `MISS` because they read persisted snapshots rather
than the Paceman response cache.

The leaderboard uses names already present in the runner sheet directly, then
uses the batched Paceman lookup above (maximum 20 unmatched names per request)
for remaining runners. It no longer waits for one Mojang request per runner.
The separate `/api/minecraft-profile?uuid=<uuid>` endpoint remains available
for individual UUID lookups. Those names are cached for 24 hours, requests are
throttled, and rate-limit responses are retried according to Mojang's
`Retry-After` header when available.

Optional settings:

- `BACKEND_HOST` (default `127.0.0.1`)
- `BACKEND_PORT` (default `3001`)
- `GRAAPH_RANKINGS_DB` (default `ranking-data/rankings.sqlite`)

`RANKING_HOST` and `RANKING_PORT` remain supported as fallback aliases.

## Data sources and refresh schedule

- 24-hour, 7-day, and 30-day snapshots use Paceman AA `getAllData` exports.
  Their refresh intervals are 5 minutes, 6 hours, and 6 hours respectively.
  The backend uses these exports directly; it does not currently detect a
  provider-side row cap.
- All-time rankings build a deduplicated name roster from the Paceman AA
  `getAllData(days=9999)` export and the public AA and Thunderless leaderboard
  sheets. The AA leaderboard uses the worksheet at `gid=1706556435`; the
  Thunderless leaderboard includes only rows marked `less`.
  Paceman's export currently returns 10,000 rows and is not paginated by this
  backend. Names in the public runner mapping sheet's columns A and B map to
  the UUID in column C, preserving aliases and current runner names. Names
  absent from that mapping fall back to Paceman
  `getPlayerInfo`. Column B in the runner mapping sheet is preferred as the
  canonical display name; column A is used when B is empty. The selected UUIDs
  are used to fetch paginated histories
  with `getAAPlayerRuns`; empty histories do not prevent the refresh. The
  snapshot refreshes daily, while recently discovered runs are synced during
  each refresh.
- Failed refreshes retry after at most 5 minutes. Existing snapshots remain
  available while a refresh is running or after a refresh fails.

All-time coverage is limited to runners discoverable through those sources;
it is not a guarantee of every historical AA runner.

The `/api/player` response includes shared split checkpoint statistics,
segment statistics for the split-average chart, and completion statistics.
Ranks use shared scores across the same roster for each snapshot period.

## Production

Run `npm run backend` as a persistent Node.js service on the VPS. Configure
the frontend's web server to proxy `/api/` to the service's local
address, and persist the SQLite directory across deployments. The Vite proxy
is for development only. The previous `/ranking-api/` routes remain available
for compatibility.

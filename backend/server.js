import 'dotenv/config'
import { createServer } from 'node:http'
import { resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { RankingStore } from './store.js'
import { buildSharedRankings } from './rankingMath.js'
import { getMinecraftProfileNameByUuid } from './minecraftProfile.js'
import { fetchPacemanWithRetry, pacemanRequestIntervalMs } from './pacemanRequest.js'
import {
  collectRunnerCandidates,
  parseRunnerIdentitySheet,
  resolveRunnerIdentity
} from './runnerIdentity.js'

const periods = [1, 7, 30, 9999]
const dayMs = 24 * 60 * 60 * 1000
const pacemanPlayerNameBatchMaxSize = 20
const pacemanResponseCacheMaxEntries = 25
const sharedPacemanCacheTtlMs = 4 * 60 * 1000
const nameResolutionTtlMs = 24 * 60 * 60 * 1000
const runnerIdentitySheetUrl = 'https://docs.google.com/spreadsheets/d/1b_ophpRolFOpeHrlG8xbiRieSYFTAGJcY9UrvE5Uxd4/export?format=csv&gid=0'
const periodRefreshIntervals = new Map([
  [1, 5 * 60 * 1000],
  [7, 6 * 60 * 60 * 1000],
  [30, 6 * 60 * 60 * 1000],
  [9999, 24 * 60 * 60 * 1000]
])

const databasePath = process.env.GRAAPH_RANKINGS_DB
  ? resolve(process.env.GRAAPH_RANKINGS_DB)
  : resolve('ranking-data', 'rankings.sqlite')
let store
const jobState = new Map()
const pacemanResponseCache = new Map()
const pacemanInFlight = new Map()
const pacemanInteractiveQueue = []
const pacemanBackgroundQueue = []
let processingPacemanQueue = false
let lastPacemanRequestAt = 0

const normalizeName = name => typeof name === 'string' ? name.trim().toLowerCase() : ''
const delay = milliseconds => new Promise(resolveDelay => setTimeout(resolveDelay, milliseconds))

async function processPacemanQueue() {
  if (processingPacemanQueue) return
  processingPacemanQueue = true
  try {
    while (pacemanInteractiveQueue.length || pacemanBackgroundQueue.length) {
      const request = pacemanInteractiveQueue.shift() || pacemanBackgroundQueue.shift()
      const wait = pacemanRequestIntervalMs - (Date.now() - lastPacemanRequestAt)
      if (wait > 0) await delay(wait)
      lastPacemanRequestAt = Date.now()

      try {
        const response = await fetchPacemanWithRetry(request.path)
        if (!response.ok) throw new Error(`Paceman API error (${response.status})`)
        request.resolve(await response.json())
      } catch (error) {
        request.reject(error)
      }
    }
  } finally {
    processingPacemanQueue = false
    if (pacemanInteractiveQueue.length || pacemanBackgroundQueue.length) {
      void processPacemanQueue()
    }
  }
}

function requestPaceman(path, priority = 'interactive') {
  return new Promise((resolveRequest, rejectRequest) => {
    const queue = priority === 'background'
      ? pacemanBackgroundQueue
      : pacemanInteractiveQueue
    queue.push({ path, resolve: resolveRequest, reject: rejectRequest })
    void processPacemanQueue()
  })
}

async function getCachedPacemanResponse(key, ttlMs, request) {
  const cached = pacemanResponseCache.get(key)
  if (cached && cached.expiresAt > Date.now()) {
    pacemanResponseCache.delete(key)
    pacemanResponseCache.set(key, cached)
    console.info(`[cache:backend] HIT paceman key=${key}`)
    return cached.value
  }
  if (cached) {
    pacemanResponseCache.delete(key)
    console.info(`[cache:backend] EXPIRED paceman key=${key}`)
  }

  const inFlight = pacemanInFlight.get(key)
  if (inFlight) {
    console.info(`[cache:backend] SHARE_IN_FLIGHT paceman key=${key}`)
    return inFlight
  }

  console.info(`[cache:backend] MISS paceman key=${key}`)
  const pending = Promise.resolve().then(request)
  pacemanInFlight.set(key, pending)
  try {
    const value = await pending
    pacemanResponseCache.set(key, { value, expiresAt: Date.now() + ttlMs })
    console.info(`[cache:backend] STORE paceman key=${key} ttlMs=${ttlMs}`)
    while (pacemanResponseCache.size > pacemanResponseCacheMaxEntries) {
      const oldestKey = pacemanResponseCache.keys().next().value
      pacemanResponseCache.delete(oldestKey)
      console.info(`[cache:backend] EVICT paceman key=${oldestKey}`)
    }
    return value
  } finally {
    if (pacemanInFlight.get(key) === pending) pacemanInFlight.delete(key)
  }
}

async function fetchAllAAData(days, priority = 'interactive') {
  const cacheTtlMs = days === 1 ? 60_000 : sharedPacemanCacheTtlMs
  return getCachedPacemanResponse(`all-data:${days}`, cacheTtlMs, async () => {
    const payload = await requestPaceman(`/stats/aa/api/getAllData/?days=${days}`, priority)
    if (!Array.isArray(payload.data)) throw new Error('Invalid Paceman AA data response')
    return payload.data
  })
}

async function fetchAAPlayerRunsPage(uuid, beforeId, priority = 'background') {
  const params = new URLSearchParams({ uuid, limit: '100' })
  if (beforeId !== null) params.set('beforeId', String(beforeId))
  const payload = await requestPaceman(`/stats/api/getAAPlayerRuns/?${params}`, priority)
  if (!Array.isArray(payload.rows) || typeof payload.hasMore !== 'boolean') {
    throw new Error('Invalid Paceman AA run history response')
  }
  if (payload.hasMore && !Number.isInteger(payload.nextCursor)) {
    throw new Error('Invalid Paceman AA run history cursor')
  }
  if (payload.rows.some(row =>
    !Number.isInteger(row?.id) ||
    !Number.isFinite(row.lastUpdated)
  )) {
    throw new Error('Invalid Paceman AA run history row')
  }
  return payload
}

async function fetchPacemanPlayerRunHistory(nickname, rankingStore = store) {
  const nicknameKey = normalizeName(nickname)
  return getCachedPacemanResponse(`player-runs:${nicknameKey}`, sharedPacemanCacheTtlMs, async () => {
    const uuid = rankingStore?.getUuidByNickname(nickname)
    const runner = uuid ? rankingStore.getRunner(uuid) : null
    if (runner?.history_complete) {
      await syncRecentRunnerHistory(runner, rankingStore)
      return [...rankingStore.iterateRuns([uuid])].map(run => ({
        ...run,
        insertTime: new Date(run.lastUpdated).toISOString()
      }))
    }

    const playerPayload = await requestPaceman(
      `/stats/api/getPlayerInfo/?names=${encodeURIComponent(nickname)}`
    )
    if (!playerPayload || typeof playerPayload !== 'object' || Array.isArray(playerPayload)) {
      throw new Error('Invalid Paceman player info response')
    }
    const player = Object.values(playerPayload).find(entry =>
      typeof entry?.nick === 'string' && normalizeName(entry.nick) === nicknameKey
    )
    if (!player) return []
    if (typeof player.id !== 'string' || !player.id.trim()) {
      throw new Error('Invalid Paceman player UUID')
    }

    const runs = []
    const seenCursors = new Set()
    let beforeId = null
    while (true) {
      const page = await fetchAAPlayerRunsPage(player.id, beforeId, 'interactive')
      runs.push(...page.rows.map(run => ({
        ...run,
        insertTime: new Date(run.lastUpdated).toISOString()
      })))
      if (!page.hasMore) break
      if (page.rows.length === 0 || seenCursors.has(page.nextCursor)) {
        throw new Error('Paceman AA history pagination did not advance')
      }
      beforeId = page.nextCursor
      seenCursors.add(beforeId)
    }
    return runs
  })
}

async function fetchPacemanPlayerNames(nicknames) {
  const cacheKey = `player-names:${nicknames.map(normalizeName).sort().join(',')}`
  const resolvedNames = await getCachedPacemanResponse(cacheKey, sharedPacemanCacheTtlMs, async () => {
    const params = new URLSearchParams({ names: nicknames.join(',') })
    const payload = await requestPaceman(`/stats/api/getPlayerInfo/?${params}`)
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new Error('Invalid Paceman player info response')
    }

    const entries = Object.entries(payload)
    return Object.fromEntries(nicknames.map(requestedName => {
      const normalizedName = normalizeName(requestedName)
      const player = payload[normalizedName] ??
        entries.find(([, entry]) => normalizeName(entry?.nick) === normalizedName)?.[1]
      const currentName = typeof player?.nick === 'string' ? player.nick.trim() : ''
      const uuid = typeof player?.id === 'string' ? player.id.trim() : ''
      const validUuid = /^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(uuid)
      return [normalizedName, currentName && validUuid ? currentName : null]
    }))
  })
  return nicknames.map(requestedName => ({
    requestedName,
    currentName: resolvedNames[normalizeName(requestedName)] ?? null
  }))
}

async function fetchTotorewaRunnerNames() {
  const username = process.env.TOTOREWA_API_USERNAME || process.env.VITE_API_USERNAME
  const password = process.env.TOTOREWA_API_PASSWORD || process.env.VITE_API_PASSWORD
  if (!username || !password) {
    throw new Error('Totorewa API credentials are not configured')
  }

  const authorization = Buffer.from(`${username}:${password}`).toString('base64')
  const response = await fetch(
    'https://mcsrapi.totorewa.com/api/leaderboard/all?cat=aa&board=rsg',
    {
      headers: { Authorization: `Basic ${authorization}` },
      signal: AbortSignal.timeout(30_000)
    }
  )
  if (!response.ok) throw new Error(`Totorewa leaderboard API error (${response.status})`)
  const payload = await response.json()
  if (!Array.isArray(payload.runs)) throw new Error('Invalid Totorewa leaderboard response')

  const names = new Set()
  for (const run of payload.runs) {
    if (!Array.isArray(run?.players) || run.players.some(player => typeof player !== 'string' || !player.trim())) {
      throw new Error('Invalid Totorewa leaderboard runner list')
    }
    run.players.forEach(player => names.add(player.trim()))
  }
  return [...names]
}

async function fetchRunnerIdentitySheet() {
  const response = await fetch(runnerIdentitySheetUrl, {
    signal: AbortSignal.timeout(30_000)
  })
  if (!response.ok) throw new Error(`Runner identity sheet error (${response.status})`)
  return parseRunnerIdentitySheet(await response.text())
}

async function resolvePacemanRunner(nickname) {
  const payload = await requestPaceman(
    `/stats/api/getPlayerInfo/?names=${encodeURIComponent(nickname)}`,
    'background'
  )
  if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
    throw new Error('Invalid Paceman player info response')
  }
  const player = Object.values(payload).find(entry =>
    typeof entry?.nick === 'string' && normalizeName(entry.nick) === normalizeName(nickname)
  )
  if (!player) return null
  if (typeof player.id !== 'string' || !player.id.trim()) {
    throw new Error('Invalid Paceman player UUID')
  }
  return { uuid: player.id, nickname: player.nick }
}

async function refreshCandidateRoster() {
  const aaData = await fetchAllAAData(9999, 'background')
  const totorewaNames = await fetchTotorewaRunnerNames()
  const sheetMappings = await fetchRunnerIdentitySheet()
  for (const [nickname, uuid] of sheetMappings) {
    store.addAlias(nickname, uuid)
  }
  const candidates = collectRunnerCandidates(aaData, totorewaNames)
  let unresolvedRunnerCount = 0
  const resolvedRunners = new Map()

  for (const candidate of candidates) {
    const identity = await resolveRunnerIdentity(candidate.nickname, sheetMappings, async nickname => {
      const cachedResolution = store.getNameResolution(nickname)
      if (cachedResolution && Date.now() - cachedResolution.checked_at < nameResolutionTtlMs) {
        return cachedResolution.uuid ? { uuid: cachedResolution.uuid, nickname } : null
      }

      const resolved = await resolvePacemanRunner(nickname)
      store.saveNameResolution(nickname, resolved?.uuid ?? null, Date.now())
      return resolved
    })
    if (!identity) {
      unresolvedRunnerCount++
      continue
    }

    const uuid = identity.uuid.trim().toLowerCase()
    const identityNickname = typeof identity.nickname === 'string' ? identity.nickname.trim() : ''
    const displayNickname = resolvedRunners.get(uuid)?.nickname ||
      identityNickname ||
      candidate.nickname
    for (const source of candidate.sources) {
      store.addRunner({ uuid, nickname: displayNickname, source })
    }
    store.addAlias(candidate.nickname, uuid)
    if (identityNickname) store.addAlias(identityNickname, uuid)
    if (!resolvedRunners.has(uuid)) resolvedRunners.set(uuid, { uuid, nickname: displayNickname })
  }

  const runners = [...resolvedRunners.keys()].map(uuid => store.getRunner(uuid))
  return {
    runnerCount: runners.length,
    unresolvedRunnerCount,
    runners
  }
}

function candidatesFromData(data) {
  const candidates = new Map()
  for (const run of data) {
    const uuid = typeof run?.uuid === 'string' ? run.uuid.trim().toLowerCase() : ''
    const nickname = typeof run?.nickname === 'string' ? run.nickname.trim() : ''
    if (!uuid || !nickname) continue
    if (!candidates.has(uuid)) {
      candidates.set(uuid, { uuid, nickname })
      store.addRunner({ uuid, nickname, source: 'aa' })
    }
    store.addAlias(nickname, uuid)
  }
  return [...candidates.values()]
}

async function refreshPeriodSnapshot(days) {
  const data = await fetchAllAAData(days, 'background')
  candidatesFromData(data)
  const candidates = store.getRunners().map(runner => ({
    uuid: runner.uuid,
    nickname: runner.nickname
  }))
  const snapshot = buildSharedRankings(data, {
    days,
    candidates,
    source: 'paceman-aa-export',
    unresolvedRunnerCount: 0
  })
  store.saveSnapshot(snapshot)
  console.info(`[rankings] Refreshed ${days}-day snapshot (${data.length} AA runs)`)
}

async function backfillRunnerHistory(runner) {
  let current = store.getRunner(runner.uuid)
  while (!current.history_complete) {
    const beforeId = current.backfill_cursor === null
      ? null
      : Number(current.backfill_cursor)
    const page = await fetchAAPlayerRunsPage(runner.uuid, beforeId)
    store.insertRuns(runner.uuid, runner.nickname, page.rows)

    if (!page.hasMore) {
      store.updateBackfill(runner.uuid, null, true)
    } else {
      if (page.rows.length === 0 || String(page.nextCursor) === current.backfill_cursor) {
        throw new Error('Paceman AA history pagination did not advance')
      }
      store.updateBackfill(runner.uuid, page.nextCursor, false)
    }
    current = store.getRunner(runner.uuid)
  }
  store.markRunnerSynced(runner.uuid, Date.now())
}

async function syncRecentRunnerHistory(runner, rankingStore = store) {
  let beforeId = null
  while (true) {
    const page = await fetchAAPlayerRunsPage(runner.uuid, beforeId)
    const unseenRows = []
    let foundExistingRun = false
    for (const row of page.rows) {
      if (rankingStore.hasRun(runner.uuid, row.id)) {
        foundExistingRun = true
        break
      }
      unseenRows.push(row)
    }
    if (unseenRows.length > 0) {
      rankingStore.insertRuns(runner.uuid, runner.nickname, unseenRows)
    }
    if (foundExistingRun || !page.hasMore) break
    beforeId = page.nextCursor
  }
  rankingStore.markRunnerSynced(runner.uuid, Date.now())
}

export function countIncompleteRunnerHistories(runners, failedRunnerUuids) {
  const incompleteRunnerUuids = new Set(
    runners.filter(runner => !runner.history_complete).map(runner => runner.uuid)
  )
  for (const uuid of failedRunnerUuids) incompleteRunnerUuids.add(uuid)
  return incompleteRunnerUuids.size
}

async function refreshAllTimeSnapshot() {
  const roster = await refreshCandidateRoster()
  const runners = roster.runners
  const failedRunnerUuids = new Set()

  for (const runner of runners) {
    try {
      if (runner.history_complete) {
        await syncRecentRunnerHistory(runner)
      } else {
        await backfillRunnerHistory(runner)
      }
    } catch (error) {
      failedRunnerUuids.add(runner.uuid)
      console.error(`[rankings] AA history sync failed for ${runner.uuid}:`, error)
    }
  }

  const currentRunners = runners.map(runner => store.getRunner(runner.uuid))
  const incompleteCount = countIncompleteRunnerHistories(currentRunners, failedRunnerUuids)
  if (incompleteCount > 0) {
    throw new Error(`All-time snapshot is waiting for ${incompleteCount} runner histories`)
  }

  const snapshot = buildSharedRankings(store.iterateRuns(currentRunners.map(runner => runner.uuid)), {
    days: 9999,
    candidates: currentRunners.map(runner => ({
      uuid: runner.uuid,
      nickname: runner.nickname
    })),
    source: 'paceman-aa-player-histories',
    unresolvedRunnerCount: roster.unresolvedRunnerCount
  })
  store.saveSnapshot(snapshot)
  console.info(`[rankings] Refreshed all-time snapshot (${roster.runnerCount} runners)`)
}

function runScheduledJob(name, task, intervalMs) {
  let running = false
  const run = async () => {
    if (running) return
    running = true
    jobState.set(name, {
      ...jobState.get(name),
      running: true,
      lastAttemptAt: new Date().toISOString()
    })
    let nextIntervalMs = intervalMs
    try {
      await task()
      jobState.set(name, {
        ...jobState.get(name),
        running: false,
        lastError: null,
        lastSuccessAt: new Date().toISOString()
      })
    } catch (error) {
      const message = error instanceof Error ? error.message : 'Unknown refresh error'
      console.error(`[rankings] ${name} refresh failed: ${message}`)
      jobState.set(name, {
        ...jobState.get(name),
        running: false,
        lastError: message
      })
      nextIntervalMs = Math.min(intervalMs, 5 * 60 * 1000)
    } finally {
      running = false
      setTimeout(run, nextIntervalMs)
    }
  }
  void run()
}

function sendJson(response, status, payload, cacheControl = 'no-store') {
  const body = JSON.stringify(payload)
  response.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': cacheControl,
    'Content-Length': Buffer.byteLength(body)
  })
  response.end(body)
}

async function handlePacemanAllDataRequest(url, response) {
  const rawDays = url.searchParams.get('days') ?? '9999'
  const days = Number(rawDays)
  if (!periods.includes(days)) {
    sendJson(response, 400, { error: 'Invalid Paceman AA period' })
    return
  }

  try {
    const data = await fetchAllAAData(days)
    sendJson(response, 200, { days, data }, 'no-store')
  } catch (error) {
    console.error(`[paceman] All-player AA data request failed for ${days} days:`, error)
    sendJson(response, 502, { error: 'Paceman AA data is unavailable' })
  }
}

async function handlePacemanPlayersRequest(url, response) {
  const rawNames = url.searchParams.get('names')
  const nicknames = rawNames?.split(',').map(name => name.trim())
  if (
    !nicknames?.length ||
    nicknames.length > pacemanPlayerNameBatchMaxSize ||
    nicknames.some(name => !name || name.length > 64)
  ) {
    sendJson(response, 400, { error: 'Invalid Paceman player name batch' })
    return
  }

  try {
    const players = await fetchPacemanPlayerNames(nicknames)
    sendJson(response, 200, { players }, 'no-store')
  } catch (error) {
    console.error('[paceman] Player-name lookup failed:', error)
    sendJson(response, 502, { error: 'Paceman player names are unavailable' })
  }
}

async function handlePacemanPlayerRunsRequest(url, response, rankingStore) {
  const nickname = url.searchParams.get('nickname')?.trim()
  if (!nickname || nickname.length > 64) {
    sendJson(response, 400, { error: 'Invalid player nickname' })
    return
  }

  try {
    const runs = await fetchPacemanPlayerRunHistory(nickname, rankingStore)
    sendJson(response, 200, { nickname, runs }, 'no-store')
  } catch (error) {
    console.error('[paceman] Player AA history request failed:', error)
    sendJson(response, 502, { error: 'Paceman player history is unavailable' })
  }
}

function handlePlayerRequest(url, response, rankingStore) {
  const nickname = url.searchParams.get('nickname')?.trim()
  const days = Number(url.searchParams.get('days'))
  if (!nickname || nickname.length > 64 || !periods.includes(days)) {
    sendJson(response, 400, { error: 'Invalid nickname or period' })
    return
  }

  const snapshot = rankingStore.getSnapshot(days)
  if (!snapshot) {
    console.info(`[snapshot:sqlite] MISS days=${days}`)
    sendJson(response, 503, { error: 'Ranking snapshot is not ready' })
    return
  }
  console.info(`[snapshot:sqlite] HIT days=${days} updatedAt=${snapshot.updatedAt}`)
  const uuid = rankingStore.getUuidByNickname(nickname)
  const player = uuid ? snapshot.players[uuid] : Object.values(snapshot.players).find(entry =>
    normalizeName(entry.nickname) === normalizeName(nickname)
  )
  if (!player) {
    sendJson(response, 404, { error: 'Runner is not in the shared ranking roster' })
    return
  }

  sendJson(response, 200, {
    days,
    updatedAt: snapshot.updatedAt,
    source: snapshot.source,
    candidateCount: snapshot.candidateCount,
    unresolvedRunnerCount: snapshot.unresolvedRunnerCount,
    completionStats: player.completions,
    segments: player.segments,
    stats: player.splits
  }, 'public, max-age=60, stale-while-revalidate=300')
}

async function handleMinecraftProfileRequest(url, response) {
  const uuid = url.searchParams.get('uuid')?.trim()
  if (!uuid || !/^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(uuid)) {
    sendJson(response, 400, { error: 'Invalid Minecraft profile UUID' })
    return
  }

  try {
    const name = await getMinecraftProfileNameByUuid(uuid)
    sendJson(response, 200, { name }, 'public, max-age=3600')
  } catch (error) {
    console.error('[profiles] Minecraft UUID lookup failed:', error)
    sendJson(response, 502, { error: 'Minecraft profile lookup failed' })
  }
}

export function createRankingHttpServer(rankingStore, jobs = new Map()) {
  return createServer((request, response) => {
    try {
      const url = new URL(request.url, 'http://localhost')
      if (request.method !== 'GET') {
        sendJson(response, 405, { error: 'Method not allowed' })
      } else if (url.pathname === '/api/health' || url.pathname === '/ranking-api/health') {
        const snapshots = Object.fromEntries(periods.map(days => {
          const snapshot = rankingStore.getSnapshot(days)
          return [days, snapshot ? {
            updatedAt: snapshot.updatedAt,
            playerCount: snapshot.playerCount,
            candidateCount: snapshot.candidateCount,
            source: snapshot.source
          } : null]
        }))
        sendJson(response, 200, { ok: true, jobs: Object.fromEntries(jobs), snapshots })
      } else if (url.pathname === '/api/player' || url.pathname === '/ranking-api/player') {
        handlePlayerRequest(url, response, rankingStore)
      } else if (url.pathname === '/api/paceman/all-data' || url.pathname === '/ranking-api/paceman/all-data') {
        void handlePacemanAllDataRequest(url, response)
      } else if (url.pathname === '/api/paceman/player-runs' || url.pathname === '/ranking-api/paceman/player-runs') {
        void handlePacemanPlayerRunsRequest(url, response, rankingStore)
      } else if (url.pathname === '/api/paceman/players' || url.pathname === '/ranking-api/paceman/players') {
        void handlePacemanPlayersRequest(url, response)
      } else if (url.pathname === '/api/minecraft-profile' || url.pathname === '/ranking-api/minecraft-profile') {
        void handleMinecraftProfileRequest(url, response)
      } else {
        sendJson(response, 404, { error: 'Not found' })
      }
    } catch (error) {
      console.error('[rankings] Request failed:', error)
      if (!response.headersSent) sendJson(response, 500, { error: 'Backend request failed' })
      else response.end()
    }
  })
}

export function startRankingServer() {
  store = new RankingStore(databasePath)
  const server = createRankingHttpServer(store, jobState)
  const port = Number(process.env.BACKEND_PORT || process.env.RANKING_PORT || 3001)
  const host = process.env.BACKEND_HOST || process.env.RANKING_HOST || '127.0.0.1'
  server.listen(port, host, () => {
    console.info(`[backend] Listening on http://${host}:${port}`)
  })

  runScheduledJob('period-1d', () => refreshPeriodSnapshot(1), periodRefreshIntervals.get(1))
  runScheduledJob('period-7d', () => refreshPeriodSnapshot(7), periodRefreshIntervals.get(7))
  runScheduledJob('period-30d', () => refreshPeriodSnapshot(30), periodRefreshIntervals.get(30))
  runScheduledJob('period-all-time', refreshAllTimeSnapshot, periodRefreshIntervals.get(9999))

  const shutdown = () => {
    server.close(() => {
      store.close()
      process.exit(0)
    })
  }
  process.once('SIGINT', shutdown)
  process.once('SIGTERM', shutdown)
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  startRankingServer()
}

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  countIncompleteRunnerHistories,
  createRankingHttpServer
} from '../backend/server.js'
import { splitNames } from '../backend/rankingMath.js'

test('all-time sync counts each failed or incomplete runner once', () => {
  const runners = [
    { uuid: 'backfill-failed', history_complete: 0 },
    { uuid: 'recent-sync-failed', history_complete: 1 },
    { uuid: 'complete', history_complete: 1 }
  ]

  assert.equal(
    countIncompleteRunnerHistories(
      runners,
      new Set(['backfill-failed', 'recent-sync-failed'])
    ),
    2
  )
})

test('backend HTTP routes expose health and expected player errors', async t => {
  const snapshots = new Map()
  const rankingStore = {
    getSnapshot: days => snapshots.get(days) ?? null,
    getUuidByNickname: () => undefined
  }
  const jobs = new Map([['period-1d', {
    running: false,
    lastAttemptAt: '2026-11-29T10:00:00.000Z',
    lastSuccessAt: '2026-11-29T10:00:01.000Z',
    lastError: null
  }]])
  const server = createRankingHttpServer(rankingStore, jobs)

  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  }))

  const address = server.address()
  const baseUrl = `http://127.0.0.1:${address.port}`

  const healthResponse = await fetch(`${baseUrl}/ranking-api/health`)
  assert.equal(healthResponse.status, 200)
  const health = await healthResponse.json()
  assert.equal(health.jobs['period-1d'].lastSuccessAt, '2026-11-29T10:00:01.000Z')
  assert.deepEqual(health.snapshots, {
    1: null,
    7: null,
    30: null,
    9999: null
  })

  const methodResponse = await fetch(`${baseUrl}/api/health`, { method: 'POST' })
  assert.equal(methodResponse.status, 405)

  const invalidResponse = await fetch(`${baseUrl}/api/player?nickname=runner&days=365`)
  assert.equal(invalidResponse.status, 400)

  const unavailableResponse = await fetch(`${baseUrl}/api/player?nickname=runner&days=1`)
  assert.equal(unavailableResponse.status, 503)
  const invalidGlobalStatsResponse = await fetch(`${baseUrl}/api/global-stats?days=365`)
  assert.equal(invalidGlobalStatsResponse.status, 400)
  const unavailableGlobalStatsResponse = await fetch(`${baseUrl}/api/global-stats?days=1`)
  assert.equal(unavailableGlobalStatsResponse.status, 503)

  snapshots.set(7, { players: {} })
  const missingPlayerResponse = await fetch(`${baseUrl}/api/player?nickname=runner&days=7`)
  assert.equal(missingPlayerResponse.status, 404)

  const unavailableSplitCountsResponse = await fetch(`${baseUrl}/api/split-counts?days=9999`)
  assert.equal(unavailableSplitCountsResponse.status, 503)
  const unavailableSplitLeadersResponse = await fetch(`${baseUrl}/api/split-leaders?days=9999`)
  assert.equal(unavailableSplitLeadersResponse.status, 503)

  const createPlayer = (nickname, count) => ({
    nickname,
    completions: { counter: count, avg: 500_000 - count, fastest: 450_000 - count },
    splits: Object.fromEntries(splitNames.map(split => [
      split,
      { counter: count, avg: 300_000 - count, fastest: 250_000 - count }
    ]))
  })
  snapshots.set(9999, {
    updatedAt: '2026-12-04T12:00:00.000Z',
    players: {
      first: createPlayer('FirstRunner', 2),
      second: createPlayer('SecondRunner', 3)
    }
  })
  const splitCountsResponse = await fetch(`${baseUrl}/api/split-counts?days=9999`)
  assert.equal(splitCountsResponse.status, 200)
  assert.deepEqual(await splitCountsResponse.json(), {
    days: 9999,
    updatedAt: '2026-12-04T12:00:00.000Z',
    counts: {
      nether: 5,
      bastion: 5,
      fortress: 5,
      stronghold: 5,
      end: 5,
      elytra: 5,
      credits: 5,
      finish: 5
    }
  })
  const splitLeadersResponse = await fetch(`${baseUrl}/api/split-leaders?days=9999`)
  assert.equal(splitLeadersResponse.status, 200)
  const splitLeaders = await splitLeadersResponse.json()
  assert.equal(splitLeaders.days, 9999)
  assert.equal(splitLeaders.leaders.nether.most.nickname, 'SecondRunner')
  assert.equal(splitLeaders.leaders.nether.most.count, 3)
  assert.equal(splitLeaders.leaders.nether.average.nickname, 'SecondRunner')
  assert.equal(splitLeaders.leaders.nether.average.average, 299_997)
  assert.equal(splitLeaders.leaders.nether.fastest.nickname, 'SecondRunner')
  assert.equal(splitLeaders.leaders.nether.fastest.time, 249_997)
  assert.equal(splitLeaders.leaders.finish.most.nickname, 'SecondRunner')
  assert.equal(splitLeaders.leaders.finish.fastest.time, 449_997)

  const globalStatsResponse = await fetch(`${baseUrl}/api/global-stats?days=9999`)
  assert.equal(globalStatsResponse.status, 200)
  assert.equal(globalStatsResponse.headers.get('cache-control'), 'public, max-age=60, stale-while-revalidate=300')
  const globalStats = await globalStatsResponse.json()
  assert.equal(globalStats.days, 9999)
  assert.equal(globalStats.updatedAt, '2026-12-04T12:00:00.000Z')
  assert.deepEqual(globalStats.players.map(player => player.nickname), ['FirstRunner', 'SecondRunner'])
  assert.equal(globalStats.players[0].splits.nether.counter, 2)
})

test('completions endpoint returns indexed history pages with a stable cursor', async t => {
  const firstRun = {
    id: 21,
    uuid: '11111111-2222-4333-8444-555555555555',
    nickname: 'Runner',
    lastUpdated: 1_700_000_000_000,
    insertTime: '2023-11-14T22:13:20.000Z',
    finish: 180_000
  }
  const requests = []
  const server = createRankingHttpServer({
    getSnapshot: days => days === 9999 ? { ready: true } : null,
    getCompletionRunsPage: (cursor, limit) => {
      requests.push({ cursor, limit })
      return requests.length === 1
        ? { runs: [firstRun], total: 2, hasMore: true }
        : { runs: [], total: null, hasMore: false }
    }
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  }))

  const baseUrl = `http://127.0.0.1:${server.address().port}`
  const firstResponse = await fetch(`${baseUrl}/api/completions?limit=1`)
  assert.equal(firstResponse.status, 200)
  assert.equal(firstResponse.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await firstResponse.json(), {
    runs: [firstRun],
    total: 2,
    nextCursor: {
      lastUpdated: firstRun.lastUpdated,
      uuid: firstRun.uuid,
      id: firstRun.id
    }
  })

  const secondResponse = await fetch(
    `${baseUrl}/api/completions?limit=1&beforeLastUpdated=${firstRun.lastUpdated}` +
    `&beforeUuid=${firstRun.uuid}&beforeId=${firstRun.id}`
  )
  assert.deepEqual(await secondResponse.json(), {
    runs: [],
    total: null,
    nextCursor: null
  })
  assert.deepEqual(requests, [
    { cursor: null, limit: 1 },
    {
      cursor: {
        lastUpdated: firstRun.lastUpdated,
        uuid: firstRun.uuid,
        id: firstRun.id
      },
      limit: 1
    }
  ])
})

test('Paceman proxy routes disable browser HTTP caching', async t => {
  const originalFetch = globalThis.fetch
  globalThis.fetch = async (input, options) => {
    const url = new URL(input)
    if (url.hostname !== 'paceman.gg') return originalFetch(input, options)
    if (url.pathname.includes('getAllData')) {
      return new Response(JSON.stringify({ data: [] }), {
        headers: { 'Content-Type': 'application/json' }
      })
    }
    if (url.pathname.includes('getPlayerInfo')) {
      const nicknames = url.searchParams.get('names')?.split(',') ?? []
      const players = Object.fromEntries(nicknames.map(nickname => [
        nickname.toLowerCase(),
        nickname === 'OldRunner'
          ? { nick: 'CurrentRunner', id: '11111111-2222-4333-8444-555555555555' }
          : nickname === 'CacheTester'
            ? { nick: nickname, id: '11111111-2222-4333-8444-555555555555' }
            : {}
      ]))
      return new Response(JSON.stringify(players), {
        headers: { 'Content-Type': 'application/json' }
      })
    }
    return new Response(JSON.stringify({
      rows: [],
      nextCursor: null,
      hasMore: false,
      loadedCount: 0
    }), {
      headers: { 'Content-Type': 'application/json' }
    })
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const server = createRankingHttpServer({
    getSnapshot: () => null,
    getUuidByNickname: () => undefined
  })
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  }))

  const baseUrl = `http://127.0.0.1:${server.address().port}`
  const allDataResponse = await originalFetch(`${baseUrl}/api/paceman/all-data?days=30`)
  assert.equal(allDataResponse.headers.get('cache-control'), 'no-store')

  const playerRunsResponse = await originalFetch(
    `${baseUrl}/api/paceman/player-runs?nickname=CacheTester`
  )
  assert.equal(playerRunsResponse.headers.get('cache-control'), 'no-store')

  const playersResponse = await originalFetch(
    `${baseUrl}/api/paceman/players?names=OldRunner%2CUnmappedRunner`
  )
  assert.equal(playersResponse.status, 200)
  assert.equal(playersResponse.headers.get('cache-control'), 'no-store')
  assert.deepEqual(await playersResponse.json(), {
    players: [
      { requestedName: 'OldRunner', currentName: 'CurrentRunner' },
      { requestedName: 'UnmappedRunner', currentName: null }
    ]
  })

  const cachedPlayersResponse = await originalFetch(
    `${baseUrl}/api/paceman/players?names=UnmappedRunner%2ColdRunner`
  )
  assert.deepEqual(await cachedPlayersResponse.json(), {
    players: [
      { requestedName: 'UnmappedRunner', currentName: null },
      { requestedName: 'oldRunner', currentName: 'CurrentRunner' }
    ]
  })

  const oversizedBatchResponse = await originalFetch(
    `${baseUrl}/api/paceman/players?names=${Array(21).fill('Runner').join('%2C')}`
  )
  assert.equal(oversizedBatchResponse.status, 400)
})

test('complete local player history only syncs recent runs on a cache miss', async t => {
  const originalFetch = globalThis.fetch
  const uuid = '11111111-2222-4333-8444-555555555555'
  const lastUpdated = 1_700_000_000_000
  const pacemanPaths = []
  globalThis.fetch = async (input, options) => {
    const url = new URL(input)
    if (url.hostname !== 'paceman.gg') return originalFetch(input, options)
    pacemanPaths.push(url.pathname)
    return new Response(JSON.stringify({
      rows: [{ id: 42, lastUpdated, nether: 220_000 }],
      nextCursor: null,
      hasMore: false
    }), {
      headers: { 'Content-Type': 'application/json' }
    })
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const storedRun = { id: 42, lastUpdated, uuid, nickname: 'Croproyt', nether: 220_000 }
  const runner = { uuid, nickname: 'Croproyt', history_complete: 1 }
  const rankingStore = {
    getUuidByNickname: nickname => nickname.toLowerCase() === 'croproyt' ? uuid : undefined,
    getRunner: () => runner,
    hasRun: (runUuid, runId) => runUuid === uuid && runId === storedRun.id,
    insertRuns: () => assert.fail('Existing local history should not be inserted again'),
    markRunnerSynced: () => {},
    *iterateRuns(uuids) {
      if (uuids.includes(uuid)) yield storedRun
    }
  }
  const server = createRankingHttpServer(rankingStore)
  await new Promise((resolve, reject) => {
    server.once('error', reject)
    server.listen(0, '127.0.0.1', resolve)
  })
  t.after(() => new Promise((resolve, reject) => {
    server.close(error => error ? reject(error) : resolve())
  }))

  const response = await originalFetch(
    `http://127.0.0.1:${server.address().port}/api/paceman/player-runs?nickname=Croproyt`
  )
  assert.equal(response.status, 200)
  const payload = await response.json()
  assert.equal(payload.runs.length, 1)
  assert.equal(payload.runs[0].insertTime, new Date(lastUpdated).toISOString())
  assert.deepEqual(pacemanPaths, ['/stats/api/getAAPlayerRuns/'])
})

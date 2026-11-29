import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  countIncompleteRunnerHistories,
  createRankingHttpServer
} from '../backend/server.js'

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

  snapshots.set(7, { players: {} })
  const missingPlayerResponse = await fetch(`${baseUrl}/api/player?nickname=runner&days=7`)
  assert.equal(missingPlayerResponse.status, 404)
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

import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  getBestGlobalAverageSplits,
  getFastestGlobalSplits,
  getGlobalSplitCounts,
  getGlobalStatsLeaderboards,
  fetchGlobalStatsSnapshot,
  getTopGlobalSplitRunners,
  fetchBestGlobalAverageSplits,
  fetchFastestGlobalSplits,
  fetchTopGlobalSplitRunners,
  fetchGlobalSplitCounts,
  fetchGlobalCompletionsPage,
  fetchRecentGlobalCompletions,
  fetchPlayerProgression,
  getDataLeaderboardByPlayer,
  getPlayerDataByDay
} from '../src/services/playerService.js'

const createStats = (counter, avg, fastest, conversion) => ({
  counter,
  avg,
  fastest,
  conversion
})
const emptyPlayerSplits = () => Object.fromEntries([
  'nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits'
].map(split => [split, createStats(0)]))

test('player split statistics ignore non-positive checkpoint times', () => {
  const insertTime = new Date().toISOString()
  const [playerSplits] = getPlayerDataByDay([
    { nickname: 'blyde_', insertTime, nether: 140_000, bastion: -25_000 },
    { nickname: 'blyde_', insertTime, nether: 150_000, bastion: 180_000 }
  ], 1, 'blyde_')

  assert.deepEqual(playerSplits.blyde_.bastion, {
    run: [180_000],
    fastest: 180_000,
    avg: 180_000,
    counter: 1
  })
})

test('global stats leaderboards use snapshot counts and expose average sample sizes', () => {
  const players = [
    {
      nickname: 'Alpha',
      completions: createStats(2, 450_000, 400_000, 100),
      splits: {
        ...emptyPlayerSplits(),
        nether: createStats(2, 140_000, 130_000)
      }
    },
    {
      nickname: 'Beta',
      completions: createStats(1, 450_000, 450_000, 100),
      splits: {
        ...emptyPlayerSplits(),
        nether: createStats(1, 140_000, 140_000)
      }
    },
    {
      nickname: 'TooFast',
      completions: createStats(1, 300_000, 300_000, 100),
      splits: emptyPlayerSplits()
    }
  ]
  const cards = getGlobalStatsLeaderboards(players)
  const netherCount = cards.find(card => card.key === 'nether-count')
  const netherAverage = cards.find(card => card.key === 'nether-average')
  const completionAverage = cards.find(card => card.key === 'finish-average')

  assert.equal(cards.find(card => card.key === 'credits-count').title, 'End Exits')
  assert.equal(cards.find(card => card.key === 'credits-average').title, 'End Exit Average')
  assert.deepEqual(netherCount.entries.map(({ nickname, value }) => [nickname, value]), [
    ['Alpha', 2],
    ['Beta', 1]
  ])
  assert.deepEqual(netherAverage.entries.map(({ nickname, value, sampleSize }) => [
    nickname,
    value,
    sampleSize
  ]), [
    ['Alpha', 140_000, 2],
    ['Beta', 140_000, 1]
  ])
  assert.deepEqual(completionAverage.entries.map(({ nickname, value }) => [nickname, value]), [
    ['TooFast', 300_000],
    ['Alpha', 450_000],
    ['Beta', 450_000]
  ])
})

test('global stats leaderboards include entries beyond the top ten', () => {
  const players = Array.from({ length: 12 }, (_, index) => ({
    nickname: `Runner ${String(index).padStart(2, '0')}`,
    completions: createStats(0),
    splits: {
      nether: createStats(index + 1, 140_000, 130_000)
    }
  }))

  const netherCount = getGlobalStatsLeaderboards(players).find(card => card.key === 'nether-count')

  assert.equal(netherCount.entries.length, 12)
  assert.equal(netherCount.entries[11].nickname, 'Runner 00')
})

test('global stats conversions use the shared snapshot conversion values', () => {
  const players = [
    {
      nickname: 'Alpha',
      completions: createStats(0),
      splits: {
        ...emptyPlayerSplits(),
        nether: createStats(2, 140_000, 130_000),
        bastion: createStats(1, 200_000, 200_000, 50)
      }
    },
    {
      nickname: 'Beta',
      completions: createStats(0),
      splits: {
        ...emptyPlayerSplits(),
        nether: createStats(1, 150_000, 150_000),
        bastion: createStats(1, 210_000, 210_000, 100)
      }
    },
    {
      nickname: 'MEGAMlNX',
      completions: createStats(1, 500_000, 500_000, 100),
      splits: {
        ...emptyPlayerSplits(),
        elytra: createStats(6, 800_000, 700_000, 100),
        credits: createStats(1, 900_000, 900_000, 100 / 6)
      }
    }
  ]
  const cards = getGlobalStatsLeaderboards(players)
  const fastest = cards.find(card => card.key === 'bastion-fastest')
  const conversion = cards.find(card => card.key === 'bastion-conversion')
  const creditsConversion = cards.find(card => card.key === 'credits-conversion')

  assert.deepEqual(fastest.entries.map(({ nickname, value }) => [nickname, value]), [
    ['Alpha', 200_000],
    ['Beta', 210_000]
  ])
  assert.deepEqual(conversion.entries.map(({ nickname, value, sampleSize, baseSampleSize }) => [
    nickname,
    value,
    sampleSize,
    baseSampleSize
  ]), [
    ['Beta', 100, 1, 1],
    ['Alpha', 50, 1, 2]
  ])
  assert.equal(creditsConversion.entries.find(entry => entry.nickname === 'MEGAMlNX').value, 100 / 6)
})

test('global stats fetches the shared ranking snapshot for the selected period', async t => {
  const originalFetch = globalThis.fetch
  let requestedUrl
  globalThis.fetch = async input => {
    requestedUrl = input
    const splits = Object.fromEntries([
      'nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits'
    ].map(split => [split, createStats(1, 100_000, 90_000, 100)]))
    return new Response(JSON.stringify({
      days: 1,
      updatedAt: '2026-12-04T12:00:00.000Z',
      players: [{ nickname: 'Runner', completions: createStats(1, 200_000, 200_000), splits }]
    }), { headers: { 'Content-Type': 'application/json' } })
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const snapshot = await fetchGlobalStatsSnapshot(1)
  assert.equal(requestedUrl, '/api/global-stats?days=1')
  assert.equal(snapshot.players[0].nickname, 'Runner')
})

test('split counts include positive checkpoints from eligible Paceman runs in the selected period', async t => {
  const now = Date.parse('2026-12-04T12:00:00.000Z')
  const recent = timestamp => new Date(now - timestamp).toISOString()
  const runs = [
    {
      insertTime: recent(60_000),
      nether: 130_000,
      bastion: 180_000,
      fortress: 240_000,
      stronghold: 300_000,
      end: 360_000,
      elytra: 420_000,
      credits: 480_000,
      finish: 480_000
    },
    { insertTime: recent(2 * 60 * 60 * 1000), nether: 125_000 },
    { insertTime: recent(25 * 60 * 60 * 1000), nether: 150_000, finish: 500_000 },
    { insertTime: recent(30_000), nether: 90_000, bastion: 150_000, finish: 400_000 },
    { insertTime: recent(20_000), nether: 130_000, end: 300_000, credits: 350_000 }
  ]
  const counts = getGlobalSplitCounts(runs, 1, now)

  assert.deepEqual(counts.map(({ key, count }) => [key, count]), [
    ['nether', 2],
    ['bastion', 1],
    ['fortress', 1],
    ['stronghold', 1],
    ['end', 1],
    ['elytra', 1],
    ['credits', 1],
    ['finish', 2]
  ])

  const weeklyCounts = getGlobalSplitCounts(runs, 7, now)
  assert.equal(weeklyCounts.find(({ key }) => key === 'nether').count, 3)
  assert.equal(weeklyCounts.find(({ key }) => key === 'finish').count, 3)
})

test('top split runners count each runner once per positive split in the last 24 hours', () => {
  const now = Date.parse('2026-12-04T12:00:00.000Z')
  const recent = timestamp => new Date(now - timestamp).toISOString()
  const runs = [
    {
      nickname: 'Alpha',
      insertTime: recent(60_000),
      nether: 130_000,
      bastion: 180_000,
      stronghold: 300_000,
      end: 360_000,
      elytra: 420_000,
      credits: 480_000,
      finish: 480_000
    },
    { nickname: 'Beta', insertTime: recent(50_000), nether: 130_000, fortress: 240_000, end: 360_000, finish: 480_000 },
    { nickname: 'Beta', insertTime: recent(40_000), nether: 140_000, fortress: 250_000, end: 370_000, finish: 490_000 },
    { nickname: 'OutsideWindow', insertTime: recent(25 * 60 * 60 * 1000), nether: 150_000, finish: 500_000 },
    { nickname: 'Ineligible', insertTime: recent(30_000), nether: 100_000, bastion: 150_000, finish: 400_000 }
  ]

  const leaders = getTopGlobalSplitRunners(runs, 1, now)

  assert.deepEqual(leaders.map(({ key, nickname, count }) => [key, nickname, count]), [
    ['nether', 'Beta', 2],
    ['bastion', 'Alpha', 1],
    ['fortress', 'Beta', 2],
    ['stronghold', 'Alpha', 1],
    ['end', 'Beta', 2],
    ['elytra', 'Alpha', 1],
    ['credits', 'Alpha', 1],
    ['finish', 'Beta', 2]
  ])
  assert.equal(getTopGlobalSplitRunners(runs, 7, now).find(({ key }) => key === 'nether').count, 2)
})

test('best average split runners have the lowest eligible split averages in the last 24 hours', () => {
  const now = Date.parse('2026-12-04T12:00:00.000Z')
  const recent = timestamp => new Date(now - timestamp).toISOString()
  const runs = [
    { nickname: 'Alpha', insertTime: recent(60_000), nether: 180_000, fortress: 300_000, finish: 500_000 },
    { nickname: 'Beta', insertTime: recent(50_000), nether: 150_000, fortress: 250_000, finish: 450_000 },
    { nickname: 'Beta', insertTime: recent(40_000), nether: 160_000, fortress: 270_000, finish: 470_000 },
    { nickname: 'Beta', insertTime: recent(30_000), nether: 100_000, bastion: 200_000 },
    { nickname: 'OutsideWindow', insertTime: recent(25 * 60 * 60 * 1000), nether: 120_001, finish: 100_000 }
  ]

  const leaders = getBestGlobalAverageSplits(runs, 1, now)

  assert.deepEqual(leaders.map(({ key, nickname, average, count }) => [
    key,
    nickname,
    average,
    count
  ]), [
    ['nether', 'Beta', 155_000, 2],
    ['bastion', null, null, 0],
    ['fortress', 'Beta', 260_000, 2],
    ['stronghold', null, null, 0],
    ['end', null, null, 0],
    ['elytra', null, null, 0],
    ['credits', null, null, 0],
    ['finish', 'Beta', 460_000, 2]
  ])
  assert.equal(getBestGlobalAverageSplits(runs, 7, now).find(({ key }) => key === 'nether').nickname, 'OutsideWindow')
})

test('fastest split runners have the lowest eligible individual times in the last 24 hours', () => {
  const now = Date.parse('2026-12-04T12:00:00.000Z')
  const recent = timestamp => new Date(now - timestamp).toISOString()
  const runs = [
    { nickname: 'Alpha', insertTime: recent(60_000), nether: 180_000, fortress: 300_000, finish: 500_000 },
    { nickname: 'Beta', insertTime: recent(50_000), nether: 150_000, fortress: 250_000, finish: 450_000 },
    { nickname: 'Beta', insertTime: recent(40_000), nether: 160_000, fortress: 270_000, finish: 470_000 },
    { nickname: 'Ineligible', insertTime: recent(30_000), nether: 100_000, bastion: 100_000, finish: 400_000 },
    { nickname: 'OutsideWindow', insertTime: recent(25 * 60 * 60 * 1000), nether: 120_001, finish: 100_000 }
  ]

  const fastest = getFastestGlobalSplits(runs, 1, now)

  assert.deepEqual(fastest.map(({ key, nickname, time }) => [key, nickname, time]), [
    ['nether', 'Beta', 150_000],
    ['bastion', null, null],
    ['fortress', 'Beta', 250_000],
    ['stronghold', null, null],
    ['end', null, null],
    ['elytra', null, null],
    ['credits', null, null],
    ['finish', 'Ineligible', 400_000]
  ])
  assert.equal(getFastestGlobalSplits(runs, 7, now).find(({ key }) => key === 'nether').nickname, 'OutsideWindow')
})

test('all-time split leaders use the ranking snapshot endpoint', async t => {
  const originalFetch = globalThis.fetch
  const requestedUrls = []
  globalThis.fetch = async input => {
    requestedUrls.push(String(input))
    return new Response(JSON.stringify({
      days: 9999,
      updatedAt: '2026-12-04T12:00:00.000Z',
      leaders: {
        nether: {
          most: { nickname: 'CountRunner', count: 100 },
          average: { nickname: 'AverageRunner', average: 150_000, count: 20 },
          fastest: { nickname: 'FastRunner', time: 100_000 }
        },
        ...Object.fromEntries([
          'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits', 'finish'
        ].map(key => [key, { most: null, average: null, fastest: null }]))
      }
    }), { headers: { 'Content-Type': 'application/json' } })
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const [most, average, fastest] = await Promise.all([
    fetchTopGlobalSplitRunners(9999),
    fetchBestGlobalAverageSplits(9999),
    fetchFastestGlobalSplits(9999)
  ])

  assert.deepEqual(requestedUrls, ['/api/split-leaders?days=9999'])
  assert.deepEqual(most[0], { key: 'nether', label: 'Nether', nickname: 'CountRunner', count: 100 })
  assert.deepEqual(average[0], {
    key: 'nether',
    label: 'Nether',
    nickname: 'AverageRunner',
    average: 150_000,
    count: 20
  })
  assert.deepEqual(fastest[0], { key: 'nether', label: 'Nether', nickname: 'FastRunner', time: 100_000 })
})

test('all-time split counts use the paginated ranking snapshot endpoint', async t => {
  const originalFetch = globalThis.fetch
  let requestedUrl
  globalThis.fetch = async input => {
    requestedUrl = String(input)
    return new Response(JSON.stringify({
      days: 9999,
      updatedAt: '2026-12-04T12:00:00.000Z',
      counts: {
        nether: 150_000,
        bastion: 100_000,
        fortress: 80_000,
        stronghold: 70_000,
        end: 65_000,
        elytra: 30_000,
        credits: 25_000,
        finish: 20_000
      }
    }), { headers: { 'Content-Type': 'application/json' } })
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const counts = await fetchGlobalSplitCounts(9999)

  assert.equal(requestedUrl, '/api/split-counts?days=9999')
  assert.deepEqual(counts.map(({ key, count }) => [key, count]), [
    ['nether', 150_000],
    ['bastion', 100_000],
    ['fortress', 80_000],
    ['stronghold', 70_000],
    ['end', 65_000],
    ['elytra', 30_000],
    ['credits', 25_000],
    ['finish', 20_000]
  ])
})

test('recent global completions expands the Paceman period until it has the latest three runs', async t => {
  const originalFetch = globalThis.fetch
  const requestedPeriods = []
  const runs = [
    { nickname: 'OlderRunner', insertTime: '2026-12-01T10:00:00.000Z', finish: 180_000 },
    { nickname: 'LatestRunner', insertTime: '2026-12-04T10:00:00.000Z', finish: 200_000 },
    { nickname: 'MiddleRunner', insertTime: '2026-12-03T10:00:00.000Z', finish: 190_000 },
    { nickname: 'NotACompletion', insertTime: '2026-12-04T11:00:00.000Z', finish: 0 }
  ]
  globalThis.fetch = async input => {
    const url = new URL(String(input), 'http://localhost')
    const days = Number(url.searchParams.get('days'))
    requestedPeriods.push(days)
    const data = days === 1 ? runs.slice(1, 2) : runs
    return new Response(JSON.stringify({ days, data }), {
      headers: { 'Content-Type': 'application/json' }
    })
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const completions = await fetchRecentGlobalCompletions()

  assert.deepEqual(requestedPeriods, [1, 7])
  assert.deepEqual(completions.map(run => run.nickname), [
    'LatestRunner',
    'MiddleRunner',
    'OlderRunner'
  ])
})

test('global completions load validated pages from the indexed backend histories', async t => {
  const originalFetch = globalThis.fetch
  const requestedUrls = []
  const nextCursor = {
    lastUpdated: 1_796_414_400_000,
    uuid: '11111111-2222-4333-8444-555555555555',
    id: 12
  }
  const run = {
    id: 13,
    uuid: nextCursor.uuid,
    nickname: 'LatestRunner',
    lastUpdated: 1_796_414_400_000,
    insertTime: '2026-12-04T10:00:00.000Z',
    finish: 200_000
  }
  globalThis.fetch = async input => {
    requestedUrls.push(new URL(String(input), 'http://localhost'))
    const cursor = requestedUrls[requestedUrls.length - 1].searchParams.has('beforeId')
    return new Response(JSON.stringify(cursor
      ? { runs: [{ ...run, id: 12 }], total: null, nextCursor: null }
      : { runs: [run], total: 101, nextCursor }), {
      headers: { 'Content-Type': 'application/json' }
    })
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const firstPage = await fetchGlobalCompletionsPage()
  const secondPage = await fetchGlobalCompletionsPage(firstPage.nextCursor)

  assert.equal(requestedUrls[0].pathname, '/api/completions')
  assert.equal(requestedUrls[0].searchParams.get('limit'), '100')
  assert.equal(requestedUrls[0].searchParams.has('beforeId'), false)
  assert.deepEqual({
    beforeLastUpdated: requestedUrls[1].searchParams.get('beforeLastUpdated'),
    beforeUuid: requestedUrls[1].searchParams.get('beforeUuid'),
    beforeId: requestedUrls[1].searchParams.get('beforeId')
  }, {
    beforeLastUpdated: String(nextCursor.lastUpdated),
    beforeUuid: nextCursor.uuid,
    beforeId: String(nextCursor.id)
  })
  assert.equal(firstPage.runs[0].nickname, 'LatestRunner')
  assert.equal(firstPage.total, 101)
  assert.equal(secondPage.runs[0].id, 12)
  assert.equal(secondPage.total, null)
  assert.equal(secondPage.nextCursor, null)
})

test('player leaderboard lookup matches a current name to a remapped Totorewa alias', async t => {
  const originalFetch = globalThis.fetch
  const uuid = '11111111-2222-4333-8444-555555555555'
  const requestedUrls = []
  globalThis.fetch = async input => {
    const url = String(input)
    requestedUrls.push(url)
    if (url.startsWith('/secure-api/api/leaderboard/search')) {
      const queriedName = new URL(url, 'http://localhost').searchParams.get('name')
      if (queriedName === 'Fr4nkey') {
        return new Response(JSON.stringify({ results: [] }), {
          headers: { 'Content-Type': 'application/json' }
        })
      }
      return new Response(JSON.stringify({
        results: [{
          run: {
            players: ['Frankey32'],
            place: 42,
            completionTime: '12:34.567'
          }
        }]
      }), { headers: { 'Content-Type': 'application/json' } })
    }
    if (url.startsWith('https://docs.google.com/spreadsheets/d/107ijqjELTQQ29KW4phUmtvYFTX9-pfHsjb18TKoWACk/')) {
      return new Response([
        'Date,Runner,IGT,Link,Status',
        '29 Nov 2026,Frankey32,3:30:19,run-link,PB'
      ].join('\n'))
    }
    if (url.startsWith('https://docs.google.com/spreadsheets/d/1b_ophpRolFOpeHrlG8xbiRieSYFTAGJcY9UrvE5Uxd4/')) {
      return new Response(`Input API Toto,Current name,UUID\nFrankey32,Fr4nkey,${uuid}`)
    }
    throw new Error(`Unexpected request: ${url}`)
  }
  t.after(() => {
    globalThis.fetch = originalFetch
  })

  const result = await getDataLeaderboardByPlayer('Fr4nkey')
  const progression = await fetchPlayerProgression('Fr4nkey')

  assert.deepEqual(result, { place: 42, completionTime: '12:34.567' })
  assert.ok(requestedUrls.some(url => url.includes('name=Frankey32')))
  assert.deepEqual(progression.map(record => record.time), [12_619_000])
})

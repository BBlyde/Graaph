import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  fetchDataPacemanApi,
  fetchPlayerProgression,
  fetchWorldRecordProgression,
  fetchPlayerRunHistory,
  getAllLeaderboardData,
  getPlayerCompletionStatsByDay,
  getPlayerDataByDay,
  trimAllDataByPlayerId,
  getPlayerStatsForAllPeriods,
  getPlayerSplitStatsForAllPeriods,
  getPlayerSegmentTimesForAllPeriods
} from '../src/services/playerService.js'

test('completion count includes only completed runs in the selected period', () => {
  const now = Date.parse('2025-01-31T12:00:00Z')
  const runs = [
    { insertTime: '2025-01-31T11:00:00Z', finish: 8_280_000 },
    { insertTime: '2025-01-31T10:00:00Z', finish: null },
    { insertTime: '2025-01-29T11:00:00Z', finish: 8_100_000 }
  ]

  assert.deepEqual(getPlayerCompletionStatsByDay(runs, 1, now), {
    counter: 1,
    fastest: 8_280_000,
    avg: 8_280_000
  })
  assert.deepEqual(getPlayerCompletionStatsByDay(runs, 7, now), {
    counter: 2,
    fastest: 8_100_000,
    avg: 8_190_000
  })
})

test('global Paceman data uses a one-minute frontend cache', async t => {
  let fetchCount = 0
  let now = 1_000_000
  t.mock.method(Date, 'now', () => now)
  t.mock.method(globalThis, 'fetch', async input => {
    fetchCount++
    assert.equal(input, '/api/paceman/all-data?days=9999')
    return new Response(JSON.stringify({ days: 9999, data: [] }))
  })

  const [first, second] = await Promise.all([
    fetchDataPacemanApi(),
    fetchDataPacemanApi()
  ])
  const third = await fetchDataPacemanApi()

  assert.equal(fetchCount, 1)
  assert.deepEqual(first, [])
  assert.deepEqual(second, [])
  assert.deepEqual(third, [])
  now += 60_001
  assert.deepEqual(await fetchDataPacemanApi(), [])
  assert.equal(fetchCount, 2)
})

test('player run history shares the one-minute frontend cache by normalized name', async t => {
  let fetchCount = 0
  t.mock.method(globalThis, 'fetch', async input => {
    fetchCount++
    const url = new URL(input, 'http://localhost')
    assert.equal(url.pathname, '/api/paceman/player-runs')
    assert.equal(url.searchParams.get('nickname').toLowerCase(), 'cachetester')
    return new Response(JSON.stringify({
      nickname: 'CacheTester',
      runs: [{ insertTime: new Date(1704067200000).toISOString(), twitch: 'CacheTester' }]
    }))
  })

  const [first, second] = await Promise.all([
    fetchPlayerRunHistory('CacheTester'),
    fetchPlayerRunHistory('cachetester')
  ])

  assert.equal(fetchCount, 1)
  assert.equal(first[0].nickname, 'CacheTester')
  assert.equal(second[0].nickname, 'cachetester')
  assert.equal(first[0].insertTime, new Date(1704067200000).toISOString())
  assert.equal(first[0].twitch, 'CacheTester')
})

test('period split statistics do not calculate local leaderboard ranks', () => {
  const insertTime = new Date().toISOString()
  const runs = [
    { nickname: 'Alpha', insertTime, nether: 180000 },
    { nickname: 'Target', insertTime, nether: 180000 },
    { nickname: 'Gamma', insertTime, nether: 150000 }
  ]

  const playerData = getPlayerDataByDay(runs, 9999, 'target')
  const stats = playerData[0].target.nether
  assert.equal(stats.avg, 180000)
  assert.deepEqual(playerData.slice(1), [{}, {}, {}, {}])
})

test('trimmed split stats include zero-count defaults before player history loads', () => {
  const playerData = getPlayerDataByDay([], 1, 'target')
  const trimmedData = trimAllDataByPlayerId(playerData, 'target')

  assert.deepEqual(trimmedData.data.nether, {
    sum: 0,
    avg: undefined,
    fastest: undefined,
    counter: 0
  })
  assert.equal(trimmedData.data.credits.counter, 0)
})

test('period stats exclude runs with credits but no elytra', () => {
  const insertTime = new Date().toISOString()
  const runs = [
    { nickname: 'Target', insertTime, nether: 180000, end: 500000, credits: 900000, elytra: 600000 },
    { nickname: 'Target', insertTime, nether: 180000, end: 500000, credits: 900000 },
    { nickname: 'Target', insertTime, nether: 180000 }
  ]

  const playerData = getPlayerDataByDay(runs, 1, 'target')

  assert.equal(playerData[0].target.nether.counter, 2)
})

test('local split conversion metrics do not assign leaderboard ranks', () => {
  const insertTime = new Date().toISOString()
  const runs = [
    ...Array.from({ length: 4 }, () => ({ nickname: 'Alpha', insertTime, nether: 180000 })),
    ...Array.from({ length: 3 }, () => ({ nickname: 'Alpha', insertTime, nether: 180000, bastion: 300000 })),
    ...Array.from({ length: 2 }, () => ({ nickname: 'Target', insertTime, nether: 180000, bastion: 300000 })),
    ...Array.from({ length: 4 }, () => ({ nickname: 'Gamma', insertTime, nether: 180000 })),
    ...Array.from({ length: 2 }, () => ({ nickname: 'Gamma', insertTime, nether: 180000, bastion: 300000 }))
  ]

  const playerData = getPlayerDataByDay(runs, 9999, 'target')
  const advancedData = trimAllDataByPlayerId(playerData, 'target')

  assert.equal(advancedData.data.bastion.counter / advancedData.data.nether.counter, 1)
  assert.equal(advancedData.data.bastion.lbConversion, undefined)
  assert.equal(advancedData.data.nether.lbConversion, undefined)
})

test('segment statistics do not calculate local leaderboard ranks', () => {
  const insertTime = new Date().toISOString()
  const runs = [
    { nickname: 'Alpha', insertTime, nether: 180000, bastion: 300000 },
    { nickname: 'Target', insertTime, nether: 180000, bastion: 300000 },
    { nickname: 'Gamma', insertTime, nether: 150000, bastion: 250000 }
  ]

  const stats = getPlayerSplitStatsForAllPeriods(runs, 'target').overworld.avgAT

  assert.equal(stats.lbAvg, undefined)
  assert.equal(stats.lbFastest, undefined)
  assert.equal(stats.lbCounter, undefined)
})

test('local segment conversion metrics do not assign leaderboard ranks', () => {
  const insertTime = new Date().toISOString()
  const runs = [
    ...Array.from({ length: 4 }, () => ({ nickname: 'Alpha', insertTime, nether: 180000 })),
    ...Array.from({ length: 3 }, () => ({ nickname: 'Alpha', insertTime, nether: 180000, bastion: 300000 })),
    ...Array.from({ length: 2 }, () => ({ nickname: 'Target', insertTime, nether: 180000, bastion: 300000 })),
    ...Array.from({ length: 4 }, () => ({ nickname: 'Gamma', insertTime, nether: 180000 })),
    ...Array.from({ length: 2 }, () => ({ nickname: 'Gamma', insertTime, nether: 180000, bastion: 300000 }))
  ]

  const stats = getPlayerSplitStatsForAllPeriods(runs, 'target')

  assert.equal(stats.nether.avgAT.counter / stats.overworld.avgAT.counter, 1)
  assert.equal(stats.nether.avgAT.lbConversion, undefined)
  assert.equal(stats.overworld.avgAT.lbConversion, undefined)
})

test('combined period stats retain each period’s averages and segment runs', () => {
  const now = Date.now()
  const runs = [
    { nickname: 'Target', insertTime: new Date(now - 60_000).toISOString(), nether: 180000, bastion: 300000 },
    { nickname: 'Target', insertTime: new Date(now - 10 * 86400000).toISOString(), nether: 200000, bastion: 320000 }
  ]

  const stats = getPlayerStatsForAllPeriods(runs, 'target')

  assert.deepEqual(stats.splitData.nether, {
    avg1d: 180000,
    avg7d: 180000,
    avg30d: 190000,
    avgAT: 190000
  })
  assert.deepEqual(stats.segmentTimes.overworld.avg1d, [180000])
  assert.deepEqual(stats.segmentTimes.overworld.avg30d, [180000, 200000])
  assert.equal(stats.segmentStats.overworld.avgAT.counter, 2)
  assert.equal(stats.segmentStats.overworld.avgAT.fastest, 180000)
})

test('player segment averages use the same runs as their segment counters', () => {
  const insertTime = new Date().toISOString()
  const stats = getPlayerStatsForAllPeriods([
    { nickname: 'Target', insertTime, nether: 180_000 },
    { nickname: 'Target', insertTime, nether: 220_000, bastion: 300_000 }
  ], 'target')

  assert.equal(stats.segmentStats.nether.avgAT.counter, 1)
  assert.equal(stats.segmentStats.nether.avgAT.avg, 80_000)
  assert.equal(stats.segmentStats.nether.avgAT.fastest, 80_000)
  assert.equal(stats.segmentTimes.nether.avgAT[0], 80_000)
  assert.equal(stats.splitData.nether.avgAT, 200_000)
  assert.equal(stats.splitData.bastion.avgAT, 300_000)
  assert.equal(stats.segmentStats.nether.avgAT.sum, undefined)
})

test('progression keeps only strictly improving times in chronological order for each runner', async t => {
  const csv = [
    'Date,Runner,IGT,Link,Status',
    '05 Jan 2025,Alpha,1:30:00,,Verified',
    '01 Jan 2025,Alpha,2:00:00,,Verified',
    '04 Jan 2025,Alpha,1:45:00,,Verified',
    '02 Jan 2025,Alpha,2:30:00,,Verified',
    '03 Jan 2025,Alpha,1:45:00,,Verified',
    '06 Jan 2025,Alpha,1:40:00,,Verified',
    '01 Jan 2025,Beta,3:00:00,,Verified',
    '02 Jan 2025,Beta,3:00:00,,Verified',
    '03 Jan 2025,Beta,2:00:00,,Verified',
    '29 Nov 2026,Frankey32,3:30:19,,Verified'
  ].join('\n')
  const runnerMappings = [
    'Input API Toto,Current name,UUID',
    'Frankey32,Fr4nkey,11111111-2222-4333-8444-555555555555',
    'Coosh,Coosh02,22222222-3333-4444-8555-666666666666'
  ].join('\n')
  t.mock.method(globalThis, 'fetch', async input => {
    const url = String(input)
    return new Response(url.includes('/1b_ophpRolFOpeHrlG8xbiRieSYFTAGJcY9UrvE5Uxd4/')
      ? runnerMappings
      : csv)
  })

  const alpha = await fetchPlayerProgression(' alpha ')
  const beta = await fetchPlayerProgression('BETA')
  const missing = await fetchPlayerProgression('unknown')
  const renamed = await fetchPlayerProgression('Fr4nkey')

  assert.deepEqual(alpha.map(record => record.time), [7200000, 6300000, 5400000])
  assert.deepEqual(alpha.map(record => new Date(record.timestamp).getUTCDate()), [1, 3, 5])
  assert.deepEqual(beta.map(record => record.time), [10800000, 7200000])
  assert.deepEqual(missing, [])
  assert.deepEqual(renamed.map(record => record.time), [12619000])
})

test('world record progression keeps only the best time across all runners per record date', async t => {
  const csv = [
    'Date,Runner,IGT,Link,Status',
    '01 Jan 2025,Alpha,2:00:00,,Verified',
    '01 Jan 2025,Beta,1:55:00,beta-link,Verified',
    '02 Jan 2025,Gamma,2:01:00,,Verified',
    '03 Jan 2025,Delta,1:50:00,,Verified',
    '03 Jan 2025,Echo,1:49:00,echo-link,Verified',
    '04 Jan 2025,Alpha,1:50:00,,Verified'
  ].join('\n')
  t.mock.method(globalThis, 'fetch', async input => {
    assert.ok(String(input).includes('107ijqjELTQQ29KW4phUmtvYFTX9-pfHsjb18TKoWACk'))
    return new Response(csv)
  })

  const records = await fetchWorldRecordProgression()

  assert.deepEqual(records.map(record => record.time), [6_900_000, 6_540_000])
  assert.deepEqual(records.map(record => new Date(record.timestamp).getUTCDate()), [1, 3])
  assert.deepEqual(records.map(record => record.runner), ['Beta', 'Echo'])
  assert.equal(records[1].link, 'echo-link')
})

test('leaderboard sheet maps aliases and falls back to Paceman names', async t => {
  const requestedUrls = []
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input, 'http://localhost')
    requestedUrls.push(url.href)
    if (url.href.includes('gid=1706556435')) {
      return new Response([
        'Leaderboard,,,,,',
        '#,Date,Runner,IGT,Status,Comment',
        '1,29 May 2025,Coosh,2:21:33,Verified,',
        '2,30 May 2025,PacemanRunner,2:22:00,Not submitted,',
        '3,31 May 2025,UnmappedRunner,2:23:00,Rejected,'
      ].join('\n'))
    }
    if (url.href.includes('1b_ophpRolFOpeHrlG8xbiRieSYFTX9-pfHsjb18TKoWACk')) {
      return new Response([
        'INPUT API TOTO,IGN TEMPORAIRE,uuid',
        'Coosh,Coosh02,11111111-2222-4333-8444-555555555555'
      ].join('\n'))
    }
    if (url.pathname === '/api/paceman/players') {
      assert.equal(url.searchParams.get('names'), 'PacemanRunner,UnmappedRunner')
      return new Response(JSON.stringify({
        players: [
          { requestedName: 'PacemanRunner', currentName: 'PacemanCurrentName' },
          { requestedName: 'UnmappedRunner', currentName: null }
        ]
      }))
    }
    throw new Error(`Unexpected request: ${url.pathname}`)
  })

  const results = await getAllLeaderboardData()

  assert.deepEqual(results.map(result => result.players[0]), [
    'Coosh02',
    'PacemanCurrentName',
    'UnmappedRunner'
  ])
  assert.equal(results[0].date, '29 May 2025')
  assert.ok(requestedUrls.some(url => url.includes('gid=1706556435')))
  assert.ok(!requestedUrls.some(url => url.includes('totorewa.com')))
  assert.ok(requestedUrls.some(url => new URL(url).pathname === '/api/paceman/players'))
})

test('thunderless leaderboard filters to less and assigns its own rank order', async t => {
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input, 'http://localhost')
    if (url.href.includes('1_15MiES6U5050GX_76Vk2Pio3Jb0QXwiPVfnGdMZ67A')) {
      return new Response([
        '#,Runner,IGT,Link,Thunder?,Date',
        '1,RunnerOne,2:02:36,one,less,12 Jul 2025',
        '2,RunnerTwo,2:03:00,two,ful,13 Jul 2025',
        '3,RunnerThree,2:04:00,three,less,14 Jul 2025'
      ].join('\n'))
    }
    if (url.hostname === 'docs.google.com' && url.href.includes('1b_ophp')) {
      return new Response('INPUT API TOTO,IGN TEMPORAIRE,uuid')
    }
    if (url.pathname === '/api/paceman/players') {
      return new Response(JSON.stringify({
        players: [
          { requestedName: 'RunnerOne', currentName: null },
          { requestedName: 'RunnerThree', currentName: null }
        ]
      }))
    }
    throw new Error(`Unexpected request: ${url.href}`)
  })

  const runs = await getAllLeaderboardData('thunderless')

  assert.deepEqual(runs.map(run => [run.place, run.players[0]]), [
    [1, 'RunnerOne'],
    [2, 'RunnerThree']
  ])
})

test('co-op leaderboard sheets group runner rows and read both player columns for 10+', async t => {
  const requestedUrls = []
  const warnings = []
  t.mock.method(console, 'warn', message => warnings.push(message))
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input, 'http://localhost')
    requestedUrls.push(url.href)
    if (url.pathname.includes('/gviz/tq')) {
      if (url.searchParams.get('gid') === '149396550') {
        return new Response([
          '"#","RTA","Date","Players","",""',
          '"1","3:09:16","29 Apr 2024","Blyde","unverifiable",""',
          '"","","","AntoLne","",""',
          '"","","","philicreep","",""',
          '"","","","pixounouille","",""'
        ].join('\n'))
      }
      if (url.searchParams.get('gid') === '980834734') {
        return new Response([
          '"#","RTA","Date","Players","",""',
          '"1","2:23:29","11 Jun 2025","CooshW","QueenKac","",""',
          '"","","","dbowzer","Snakezy","","Unverifiable"',
          '"2","21:01:00","04/11/2021","","","",""'
        ].join('\n'))
      }
    }
    if (url.hostname === 'docs.google.com' && url.href.includes('1b_ophp')) {
      return new Response('INPUT API TOTO,IGN TEMPORAIRE,uuid')
    }
    if (url.pathname === '/api/paceman/players') {
      const names = url.searchParams.get('names').split(',')
      return new Response(JSON.stringify({
        players: names.map(requestedName => ({ requestedName, currentName: null }))
      }))
    }
    throw new Error(`Unexpected request: ${url.href}`)
  })

  const quads = await getAllLeaderboardData('quads')
  const tenPlus = await getAllLeaderboardData('10+')

  assert.deepEqual(quads[0], {
    place: 1,
    players: ['Blyde', 'AntoLne', 'philicreep', 'pixounouille'],
    completionTime: '3:09:16',
    date: '29 Apr 2024'
  })
  assert.deepEqual(tenPlus[0].players, ['CooshW', 'QueenKac', 'dbowzer', 'Snakezy'])
  assert.equal(tenPlus[0].date, '11 Jun 2025')
  assert.equal(tenPlus.length, 1)
  assert.deepEqual(warnings, ['Skipping cooperative leaderboard entry #2 with no runners'])
  assert.ok(requestedUrls.some(url => url.includes('gid=149396550')))
  assert.ok(requestedUrls.some(url => url.includes('gid=980834734')))
})

test('leaderboard name lookups are split into batches of 20', async t => {
  const nicknames = Array.from({ length: 21 }, (_, index) => `Runner${index}`)
  const requestedBatches = []
  t.mock.method(globalThis, 'fetch', async input => {
    const url = new URL(input, 'http://localhost')
    if (url.hostname === 'docs.google.com' && url.href.includes('1b_ophp')) {
      return new Response('INPUT API TOTO,IGN TEMPORAIRE,uuid')
    }
    if (url.href.includes('gid=1706556435')) {
      return new Response([
        'Leaderboard,,,,,',
        '#,Date,Runner,IGT,Status,Comment',
        ...nicknames.map((player, index) => `${index + 1},01 Jan 2025,${player},1:23,Verified,`)
      ].join('\n'))
    }
    if (url.pathname === '/api/paceman/players') {
      const batch = url.searchParams.get('names').split(',')
      requestedBatches.push(batch)
      return new Response(JSON.stringify({
        players: batch.map(requestedName => ({
          requestedName,
          currentName: `Current${requestedName}`
        }))
      }))
    }
    throw new Error(`Unexpected request: ${url.pathname}`)
  })

  const runs = await getAllLeaderboardData()

  assert.deepEqual(requestedBatches.map(batch => batch.length), [20, 1])
  assert.equal(runs.length, 21)
  assert.equal(runs[20].players[0], 'CurrentRunner20')
})

test('segment distributions include each run’s Outer End time', () => {
  const runs = [
    { nickname: 'Alpha', insertTime: new Date().toISOString(), nether: 180000, end: 500000, elytra: 600000, credits: 900000 },
    { nickname: 'Alpha', insertTime: new Date().toISOString(), nether: 190000, end: 600000, elytra: 700000, credits: 1100000 }
  ]

  const segmentTimes = getPlayerSegmentTimesForAllPeriods(runs, 'alpha')

  assert.deepEqual(segmentTimes.elytra.avgAT, [300000, 400000])
  assert.deepEqual(segmentTimes.elytra.avg1d, [300000, 400000])
})

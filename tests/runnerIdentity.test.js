import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  collectRunnerCandidates,
  parseLeaderboardSheetRunnerNames,
  parseRunnerIdentitySheet,
  parseRunnerIdentitySheetEntries,
  resolveRunnerIdentity
} from '../backend/runnerIdentity.js'

test('runner identity sheet maps column A and B names to column C UUIDs', () => {
  const mappings = parseRunnerIdentitySheet([
    'playername,temporary,uuid',
    '"Runner, One",CurrentOne,d3cc10c7-4bfe-460e-9c5a-5ec288541cee',
    'Runner Two,,73FA5A48-F24F-49FD-86C7-4746C792D400'
  ].join('\r\n'))

  assert.equal(mappings.get('runner, one'), 'd3cc10c7-4bfe-460e-9c5a-5ec288541cee')
  assert.equal(mappings.get('currentone'), 'd3cc10c7-4bfe-460e-9c5a-5ec288541cee')
  assert.equal(mappings.get('runner two'), '73fa5a48-f24f-49fd-86c7-4746c792d400')
})

test('leaderboard sheet parser reads the titled AA tab and all published rows', () => {
  const names = parseLeaderboardSheetRunnerNames([
    'Leaderboard,,,,,',
    '#,Date,Runner,IGT,Status,Comment',
    '1,29 May 2025,RunnerOne,2:05:48,Verified,',
    '2,30 May 2025,RunnerTwo,2:06:00,Rejected,'
  ].join('\n'))

  assert.deepEqual(names, ['RunnerOne', 'RunnerTwo'])
})

test('thunderless roster includes only less entries', () => {
  const names = parseLeaderboardSheetRunnerNames([
    '#,Runner,IGT,Link,Thunder?,Date',
    '1,RunnerOne,2:02:36,one,less,12 Jul 2025',
    '2,RunnerTwo,2:03:00,two,ful,13 Jul 2025',
    '3,RunnerThree,2:04:00,three,less,14 Jul 2025'
  ].join('\n'), true)

  assert.deepEqual(names, ['RunnerOne', 'RunnerThree'])
})

test('runner identity sheet entries preserve names for complete roster discovery', () => {
  const entries = parseRunnerIdentitySheetEntries([
    'playername,temporary,uuid',
    'OldRunner,CurrentRunner,d3cc10c7-4bfe-460e-9c5a-5ec288541cee'
  ].join('\n'))

  assert.deepEqual(entries, [
    {
      nickname: 'OldRunner',
      uuid: 'd3cc10c7-4bfe-460e-9c5a-5ec288541cee',
      canonicalNickname: 'CurrentRunner'
    },
    {
      nickname: 'CurrentRunner',
      uuid: 'd3cc10c7-4bfe-460e-9c5a-5ec288541cee',
      canonicalNickname: 'CurrentRunner'
    }
  ])
})

test('runner identity sheet rejects invalid and conflicting UUID mappings', () => {
  assert.throws(
    () => parseRunnerIdentitySheet('playername,temporary,uuid\nRunner,,not-a-uuid'),
    /Invalid UUID/
  )
  assert.throws(
    () => parseRunnerIdentitySheet([
      'playername,temporary,uuid',
      'Runner,,d3cc10c7-4bfe-460e-9c5a-5ec288541cee',
      'runner,,73fa5a48-f24f-49fd-86c7-4746c792d400'
    ].join('\n')),
    /Conflicting UUID mappings/
  )
})

test('runner candidates merge all roster sources without case-insensitive duplicates', () => {
  const candidates = collectRunnerCandidates(
    [{ nickname: 'RunnerOne' }, { nickname: 'RunnerTwo' }, { nickname: 'RunnerOne' }],
    ['runnerone', 'RunnerThree'],
    [{ nickname: 'RunnerFour' }, { nickname: 'runnerone' }]
  )

  assert.equal(candidates.length, 4)
  assert.equal(candidates[0].nickname, 'RunnerOne')
  assert.deepEqual([...candidates[0].sources], ['aa', 'leaderboard', 'sheet'])
  assert.deepEqual([...candidates[2].sources], ['leaderboard'])
  assert.deepEqual([...candidates[3].sources], ['sheet'])
})

test('sheet UUIDs take precedence and profile resolution is the fallback', async () => {
  const sheetUuid = 'd3cc10c7-4bfe-460e-9c5a-5ec288541cee'
  const mappings = new Map([['runner', sheetUuid]])
  let fallbackCalls = 0

  const mapped = await resolveRunnerIdentity('Runner', mappings, async () => {
    fallbackCalls++
    return null
  })
  const fallback = await resolveRunnerIdentity('Other', mappings, async nickname => {
    fallbackCalls++
    return { uuid: 'profile-uuid', nickname }
  })

  assert.deepEqual(mapped, { uuid: sheetUuid, nickname: 'Runner' })
  assert.deepEqual(fallback, { uuid: 'profile-uuid', nickname: 'Other' })
  assert.equal(fallbackCalls, 1)
})

test('runner identity aliases use column B as the canonical display name', async () => {
  const entries = parseRunnerIdentitySheetEntries([
    'playername,temporary,uuid',
    'cooshW,coosh02,d3cc10c7-4bfe-460e-9c5a-5ec288541cee'
  ].join('\n'))
  const mappings = new Map(entries.map(({ nickname, uuid, canonicalNickname }) => [
    nickname.toLowerCase(),
    { uuid, canonicalNickname }
  ]))

  const identity = await resolveRunnerIdentity('cooshW', mappings, async () => {
    throw new Error('Mapped aliases should not require profile resolution')
  })

  assert.deepEqual(identity, {
    uuid: 'd3cc10c7-4bfe-460e-9c5a-5ec288541cee',
    nickname: 'coosh02'
  })
})

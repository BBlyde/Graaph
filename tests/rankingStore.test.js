import { test } from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, rmSync } from 'node:fs'
import { DatabaseSync } from 'node:sqlite'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { RankingStore } from '../backend/store.js'

test('ranking store persists runner identities, history rows, and snapshots', () => {
  const directory = mkdtempSync(join(tmpdir(), 'graaph-rankings-'))
  const databasePath = join(directory, 'rankings.sqlite')
  let store = new RankingStore(databasePath)
  try {
    store.addRunner({ uuid: 'UUID-ONE', nickname: 'RunnerOne', source: 'aa' })
    store.addRunner({ uuid: 'UUID-TWO', nickname: 'RunnerTwo', source: 'sheet' })
    store.addAlias('OldName', 'UUID-ONE')
    store.insertRuns('uuid-one', 'RunnerOne', [
      { id: 12, lastUpdated: 1_700_000_000_000, nether: 220_000 }
    ])
    store.insertRuns('uuid-two', 'RunnerTwo', [
      { id: 13, lastUpdated: 1_700_000_000_001, nether: 230_000 }
    ])
    store.saveSnapshot({
      days: 7,
      updatedAt: '2026-11-28T00:00:00.000Z',
      source: 'test',
      players: { 'uuid-one': { nickname: 'RunnerOne', splits: {} } }
    })

    store.close()
    store = new RankingStore(databasePath)
    assert.equal(store.getUuidByNickname('oldname'), 'uuid-one')
    assert.equal(store.hasRun('uuid-one', 12), true)
    assert.equal([...store.iterateRuns()][0].nickname, 'RunnerOne')
    assert.deepEqual(
      [...store.iterateRuns(['UUID-ONE'])].map(run => run.uuid),
      ['uuid-one']
    )
    assert.equal(store.getSnapshot(7).players['uuid-one'].nickname, 'RunnerOne')
    assert.throws(() => store.insertRuns('uuid-one', 'RunnerOne', [
      { id: 13, lastUpdated: 1_700_000_000_001, nether: 220_000 },
      { id: 'invalid', lastUpdated: 1_700_000_000_002 }
    ]), /Invalid AA run history row/)
    assert.equal(store.hasRun('uuid-one', 13), false)
  } finally {
    store.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('ranking store migrates the legacy runner source column', () => {
  const directory = mkdtempSync(join(tmpdir(), 'graaph-rankings-migration-'))
  const databasePath = join(directory, 'rankings.sqlite')
  const legacyDatabase = new DatabaseSync(databasePath)
  legacyDatabase.exec(`
    CREATE TABLE runners (
      uuid TEXT PRIMARY KEY,
      nickname TEXT NOT NULL,
      source_aa INTEGER NOT NULL DEFAULT 0,
      source_totorewa INTEGER NOT NULL DEFAULT 0,
      history_complete INTEGER NOT NULL DEFAULT 0,
      backfill_cursor TEXT,
      last_sync_at INTEGER
    );
    INSERT INTO runners (uuid, nickname, source_totorewa)
    VALUES ('legacy-uuid', 'LegacyRunner', 1);
  `)
  legacyDatabase.close()

  const store = new RankingStore(databasePath)
  try {
    assert.equal(store.getRunner('legacy-uuid').source_sheet, 1)
  } finally {
    store.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

test('ranking store pages completion histories newest first without skipping cursor ties', () => {
  const directory = mkdtempSync(join(tmpdir(), 'graaph-completions-'))
  const store = new RankingStore(join(directory, 'rankings.sqlite'))
  try {
    store.addRunner({ uuid: 'uuid-one', nickname: 'RunnerOne', source: 'aa' })
    store.addRunner({ uuid: 'uuid-two', nickname: 'RunnerTwo', source: 'aa' })
    store.insertRuns('uuid-one', 'RunnerOne', [
      { id: 12, lastUpdated: 1_000, finish: 180_000 },
      { id: 13, lastUpdated: 1_000, finish: 0 },
      { id: 14, lastUpdated: 1_000, finish: 190_000 }
    ])
    store.insertRuns('uuid-two', 'RunnerTwo', [
      { id: 21, lastUpdated: 1_000, finish: 200_000 },
      { id: 22, lastUpdated: 2_000, finish: 210_000 }
    ])

    const firstPage = store.getCompletionRunsPage(null, 2)
    const secondPage = store.getCompletionRunsPage({
      lastUpdated: firstPage.runs[1].lastUpdated,
      uuid: firstPage.runs[1].uuid,
      id: firstPage.runs[1].id
    }, 2)

    assert.deepEqual(firstPage.runs.map(run => [run.nickname, run.id]), [
      ['RunnerTwo', 22],
      ['RunnerTwo', 21]
    ])
    assert.deepEqual(secondPage.runs.map(run => [run.nickname, run.id]), [
      ['RunnerOne', 14],
      ['RunnerOne', 12]
    ])
    assert.equal(firstPage.total, 4)
    assert.equal(firstPage.hasMore, true)
    assert.equal(secondPage.total, null)
    assert.equal(secondPage.hasMore, false)
    assert.equal(firstPage.runs[0].insertTime, new Date(2_000).toISOString())
  } finally {
    store.close()
    rmSync(directory, { recursive: true, force: true })
  }
})

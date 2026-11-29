import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  fetchPlayerProgression,
  getDataLeaderboardByPlayer
} from '../src/services/playerService.js'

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

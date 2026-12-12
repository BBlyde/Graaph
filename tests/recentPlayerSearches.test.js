import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  loadRecentPlayers,
  saveRecentPlayer
} from '../src/services/recentPlayerSearches.js'

function createStorage(initialValue = null) {
  let value = initialValue
  return {
    getItem() {
      return value
    },
    setItem(key, nextValue) {
      value = nextValue
    }
  }
}

test('recent player searches are shared, deduplicated, and moved to the front', () => {
  const storage = createStorage(JSON.stringify(['RunnerOne', 'RunnerTwo']))

  const loadedPlayers = loadRecentPlayers(storage)
  const updatedPlayers = saveRecentPlayer(' runnerone ', loadedPlayers, storage)

  assert.deepEqual(updatedPlayers, ['runnerone', 'RunnerTwo'])
  assert.deepEqual(loadRecentPlayers(storage), ['runnerone', 'RunnerTwo'])
})

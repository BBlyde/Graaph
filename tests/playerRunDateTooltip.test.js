import { test } from 'node:test'
import assert from 'node:assert/strict'
import {
  formatRelativeDaysAgo,
  formatRunTooltipDate
} from '../src/composables/useRunDateTooltip.js'

test('run tooltip dates use local time and ordinal day suffixes', () => {
  const previousTimeZone = process.env.TZ
  process.env.TZ = 'America/Los_Angeles'

  try {
    assert.match(formatRunTooltipDate('2025-01-01T01:02:03Z'), /Dec 31st 2024/)

    for (const [day, suffix] of [
      [1, 'st'],
      [2, 'nd'],
      [3, 'rd'],
      [4, 'th'],
      [11, 'th'],
      [12, 'th'],
      [13, 'th'],
      [21, 'st'],
      [22, 'nd'],
      [23, 'rd'],
      [31, 'st']
    ]) {
      const value = new Date(Date.UTC(2025, 0, day, 12)).toISOString()
      assert.match(formatRunTooltipDate(value), new RegExp(`Jan ${day}${suffix} 2025`))
    }
  } finally {
    if (previousTimeZone === undefined) {
      delete process.env.TZ
    } else {
      process.env.TZ = previousTimeZone
    }
  }
})

test('relative run dates switch from days to months and years', () => {
  assert.equal(formatRelativeDaysAgo(1), '1 day ago')
  assert.equal(formatRelativeDaysAgo(29), '29 days ago')
  assert.equal(formatRelativeDaysAgo(30), '1 month ago')
  assert.equal(formatRelativeDaysAgo(60), '2 months ago')
  assert.equal(formatRelativeDaysAgo(366), '1 year ago')
  assert.equal(formatRelativeDaysAgo(730), '2 years ago')
})

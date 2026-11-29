import { test } from 'node:test'
import assert from 'node:assert/strict'
import { fetchPacemanWithRetry } from '../backend/pacemanRequest.js'

test('Paceman requests retry rate limits and honor Retry-After', async () => {
  const originalFetch = globalThis.fetch
  let requestCount = 0
  globalThis.fetch = async () => {
    requestCount++
    if (requestCount === 1) {
      return new Response(null, {
        status: 429,
        headers: { 'Retry-After': '0' }
      })
    }
    return new Response(JSON.stringify({ ok: true }), {
      headers: { 'Content-Type': 'application/json' }
    })
  }

  try {
    const response = await fetchPacemanWithRetry('/stats/aa/api/getAllData/?days=9999')
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { ok: true })
    assert.equal(requestCount, 2)
  } finally {
    globalThis.fetch = originalFetch
  }
})

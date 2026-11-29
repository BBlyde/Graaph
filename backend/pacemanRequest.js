export const pacemanRequestIntervalMs = 600

const pacemanMaxRetries = 4
const maxRetryDelayMs = 60_000
const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

function getRetryDelay(response, attempt) {
  const retryAfter = response.headers.get('retry-after')
  if (retryAfter) {
    const seconds = Number(retryAfter)
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1_000)

    const retryAt = Date.parse(retryAfter)
    if (Number.isFinite(retryAt)) return Math.max(0, retryAt - Date.now())
  }
  return Math.min(maxRetryDelayMs, 2_000 * (2 ** attempt))
}

export async function fetchPacemanWithRetry(path) {
  let attempt = 0
  while (true) {
    const response = await fetch(new URL(path, 'https://paceman.gg'), {
      signal: AbortSignal.timeout(30_000)
    })
    if (response.status !== 429 || attempt >= pacemanMaxRetries) return response

    await response.body?.cancel()
    const retryDelayMs = Math.max(pacemanRequestIntervalMs, getRetryDelay(response, attempt))
    console.warn(`[upstream:paceman] RETRY delayMs=${retryDelayMs} path=${path}`)
    await delay(retryDelayMs)
    attempt++
  }
}

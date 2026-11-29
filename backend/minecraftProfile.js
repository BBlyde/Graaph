const profileCacheTtlMs = 24 * 60 * 60 * 1000
const profileCacheMaxEntries = 1_000
const profileRequestIntervalMs = 1_000
const profileMaxRetries = 4
const profileCache = new Map()
const profileRequests = new Map()
let profileRequestQueue = Promise.resolve()
let lastProfileRequestAt = 0

const delay = milliseconds => new Promise(resolve => setTimeout(resolve, milliseconds))

function getRetryDelay(response, attempt) {
  const retryAfter = response.headers.get('retry-after')
  if (retryAfter) {
    const seconds = Number(retryAfter)
    if (Number.isFinite(seconds)) return Math.max(0, seconds * 1_000)

    const retryAt = Date.parse(retryAfter)
    if (Number.isFinite(retryAt)) return Math.max(0, retryAt - Date.now())
  }
  return Math.min(60_000, 2_000 * (2 ** attempt))
}

async function requestMinecraftProfileName(uuid) {
  let attempt = 0
  while (true) {
    const wait = profileRequestIntervalMs - (Date.now() - lastProfileRequestAt)
    if (wait > 0) await delay(wait)
    lastProfileRequestAt = Date.now()

    const startedAt = Date.now()
    console.info(`[upstream:minecraft] GET attempt=${attempt + 1} uuid=${uuid}`)
    const response = await fetch(
      `https://sessionserver.mojang.com/session/minecraft/profile/${uuid}`,
      { signal: AbortSignal.timeout(10_000) }
    )
    console.info(
      `[upstream:minecraft] RESPONSE status=${response.status} durationMs=${Date.now() - startedAt} uuid=${uuid}`
    )
    if (response.status === 429 && attempt < profileMaxRetries) {
      const retryDelayMs = getRetryDelay(response, attempt)
      console.warn(`[upstream:minecraft] RETRY delayMs=${retryDelayMs} uuid=${uuid}`)
      await delay(retryDelayMs)
      attempt++
      continue
    }
    if (!response.ok) throw new Error(`Minecraft profile API error (${response.status})`)

    const profile = await response.json()
    if (typeof profile.name !== 'string' || !profile.name.trim()) {
      throw new Error('Invalid Minecraft profile API response')
    }
    return profile.name.trim()
  }
}

export async function getMinecraftProfileNameByUuid(uuid) {
  const normalizedUuid = typeof uuid === 'string'
    ? uuid.replace(/-/g, '').toLowerCase()
    : ''
  if (!/^[0-9a-f]{32}$/.test(normalizedUuid)) {
    throw new Error('Invalid Minecraft profile UUID')
  }

  const now = Date.now()
  let expiredCount = 0
  for (const [cachedUuid, cachedProfile] of profileCache) {
    if (cachedProfile.expiresAt <= now) {
      profileCache.delete(cachedUuid)
      expiredCount++
    }
  }
  if (expiredCount > 0) {
    console.info(`[cache:backend] PRUNE minecraft-profile expiredEntries=${expiredCount}`)
  }

  const cachedProfile = profileCache.get(normalizedUuid)
  if (cachedProfile && cachedProfile.expiresAt > now) {
    profileCache.delete(normalizedUuid)
    profileCache.set(normalizedUuid, cachedProfile)
    console.info(`[cache:backend] HIT minecraft-profile uuid=${normalizedUuid}`)
    return cachedProfile.name
  }
  if (cachedProfile) profileCache.delete(normalizedUuid)

  const pendingRequest = profileRequests.get(normalizedUuid)
  if (pendingRequest) {
    console.info(`[cache:backend] SHARE_IN_FLIGHT minecraft-profile uuid=${normalizedUuid}`)
    return pendingRequest
  }

  console.info(`[cache:backend] MISS minecraft-profile uuid=${normalizedUuid}`)
  const queuedRequest = profileRequestQueue.then(() => requestMinecraftProfileName(normalizedUuid))
  profileRequestQueue = queuedRequest.catch(() => {})
  const request = queuedRequest.then(name => {
    profileCache.delete(normalizedUuid)
    profileCache.set(normalizedUuid, {
      name,
      expiresAt: Date.now() + profileCacheTtlMs
    })
    console.info(
      `[cache:backend] STORE minecraft-profile uuid=${normalizedUuid} ttlMs=${profileCacheTtlMs}`
    )
    while (profileCache.size > profileCacheMaxEntries) {
      const oldestUuid = profileCache.keys().next().value
      profileCache.delete(oldestUuid)
      console.info(`[cache:backend] EVICT minecraft-profile uuid=${oldestUuid}`)
    }
    return name
  })

  profileRequests.set(normalizedUuid, request)
  try {
    return await request
  } finally {
    if (profileRequests.get(normalizedUuid) === request) {
      profileRequests.delete(normalizedUuid)
    }
  }
}

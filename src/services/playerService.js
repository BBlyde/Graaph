const progressionSheetUrl = 'https://docs.google.com/spreadsheets/d/107ijqjELTQQ29KW4phUmtvYFTX9-pfHsjb18TKoWACk/gviz/tq?tqx=out:csv&gid=735237004'
const leaderboardAaSheetUrl = 'https://docs.google.com/spreadsheets/d/107ijqjELTQQ29KW4phUmtvYFTX9-pfHsjb18TKoWACk/export?format=csv&gid=1706556435'
const leaderboardThunderlessSheetUrl = 'https://docs.google.com/spreadsheets/d/1_15MiES6U5050GX_76Vk2Pio3Jb0QXwiPVfnGdMZ67A/export?format=csv&gid=0'
const cooperativeLeaderboardSpreadsheetId = '1aNVGPTba4CfV8jhVMTsOhmsg3ioi3y2Ov6syr2SWPYI'
const cooperativeLeaderboardTabs = [
  { value: 'duos', label: 'Duos', gid: 0, playerColumns: [3] },
  { value: 'trios', label: 'Trios', gid: 1963643729, playerColumns: [3] },
  { value: 'quads', label: 'Quads', gid: 149396550, playerColumns: [3] },
  { value: '5-9', label: '5-9', gid: 657092107, playerColumns: [3] },
  { value: '10+', label: '10+', gid: 980834734, playerColumns: [3, 4] }
]
export const leaderboardBoardOptions = [
  { value: 'aa', label: 'Solo' },
  { value: 'thunderless', label: 'Thunderless' },
  ...cooperativeLeaderboardTabs.map(({ value, label }) => ({ value, label }))
]
const leaderboardRunnersSheetUrl = 'https://docs.google.com/spreadsheets/d/1b_ophpRolFOpeHrlG8xbiRieSYFTAGJcY9UrvE5Uxd4/export?format=csv&gid=0'
const leaderboardPlayerNameBatchSize = 20
const responseCacheEnabled = true
const responseCache = new Map()
const responseCacheTtlMs = 60_000
const responseCacheDatabaseName = 'graaph-api-cache'
const responseCacheStoreName = 'responses'
let responseCacheDatabasePromise = null

function hasReachedNetherOrEnd(run) {
  return (run.nether > 120000 || run.end) && !(run.credits && !run.elytra)
}

function openResponseCacheDatabase() {
  if (typeof indexedDB === 'undefined') return Promise.resolve(null)
  if (responseCacheDatabasePromise) return responseCacheDatabasePromise

  responseCacheDatabasePromise = new Promise((resolve, reject) => {
    let settled = false
    const request = indexedDB.open(responseCacheDatabaseName, 1)
    request.onupgradeneeded = () => {
      const database = request.result
      const store = database.objectStoreNames.contains(responseCacheStoreName)
        ? request.transaction.objectStore(responseCacheStoreName)
        : database.createObjectStore(responseCacheStoreName, { keyPath: 'key' })
      if (!store.indexNames.contains('expiresAt')) store.createIndex('expiresAt', 'expiresAt')
    }
    request.onsuccess = () => {
      const database = request.result
      if (settled) {
        database.close()
        return
      }
      settled = true
      database.onversionchange = () => {
        database.close()
        responseCacheDatabasePromise = null
      }
      resolve(database)
    }
    request.onerror = () => {
      if (settled) return
      settled = true
      reject(request.error ?? new Error('Unable to open persistent API cache'))
    }
    request.onblocked = () => {
      if (settled) return
      settled = true
      reject(new Error('Persistent API cache database is blocked'))
    }
  }).catch(error => {
    responseCacheDatabasePromise = null
    throw error
  })

  return responseCacheDatabasePromise
}

function waitForTransaction(transaction) {
  return new Promise((resolve, reject) => {
    transaction.oncomplete = resolve
    transaction.onerror = () => reject(transaction.error ?? new Error('Persistent API cache transaction failed'))
    transaction.onabort = () => reject(transaction.error ?? new Error('Persistent API cache transaction was aborted'))
  })
}

async function readPersistentResponseCache(key) {
  const database = await openResponseCacheDatabase()
  if (!database) return null

  const transaction = database.transaction(responseCacheStoreName, 'readwrite')
  const transactionComplete = waitForTransaction(transaction)
  const store = transaction.objectStore(responseCacheStoreName)
  let cachedRecord = null
  const request = store.get(key)
  request.onsuccess = () => {
    const record = request.result
    if (record && record.expiresAt > Date.now()) cachedRecord = record
  }
  const cleanupRequest = store.index('expiresAt').openCursor(IDBKeyRange.upperBound(Date.now()))
  cleanupRequest.onsuccess = () => {
    const cursor = cleanupRequest.result
    if (!cursor) return
    cursor.delete()
    cursor.continue()
  }

  await transactionComplete
  return cachedRecord
}

async function writePersistentResponseCache(key, value, expiresAt) {
  const database = await openResponseCacheDatabase()
  if (!database) return

  const transaction = database.transaction(responseCacheStoreName, 'readwrite')
  const transactionComplete = waitForTransaction(transaction)
  transaction.objectStore(responseCacheStoreName).put({ key, value, expiresAt })
  await transactionComplete
}

function getCachedRequest(key, request) {
  if (!responseCacheEnabled) {
    console.info(`[cache:frontend] BYPASS key=${key} reason=cache-disabled`)
    return request()
  }

  const cachedEntry = responseCache.get(key)
  if (cachedEntry && cachedEntry.expiresAt > Date.now()) {
    console.info(`[cache:frontend] MEMORY_HIT_OR_IN_FLIGHT key=${key}`)
    return cachedEntry.promise
  }
  if (cachedEntry) console.info(`[cache:frontend] MEMORY_EXPIRED key=${key}`)

  const entry = { expiresAt: Infinity, promise: null }
  entry.promise = Promise.resolve().then(async () => {
    let persistentRecord
    try {
      persistentRecord = await readPersistentResponseCache(key)
    } catch (error) {
      console.warn('Unable to read persistent API cache; fetching fresh data:', error)
    }

    if (persistentRecord) {
      console.info(`[cache:frontend] INDEXEDDB_HIT key=${key}`)
      if (responseCache.get(key) === entry) entry.expiresAt = persistentRecord.expiresAt
      return persistentRecord.value
    }

    console.info(`[cache:frontend] MISS key=${key} source=fetch`)
    const value = await request()
    const expiresAt = Date.now() + responseCacheTtlMs
    if (responseCache.get(key) === entry) entry.expiresAt = expiresAt
    console.info(`[cache:frontend] STORED key=${key} ttlMs=${responseCacheTtlMs}`)
    writePersistentResponseCache(key, value, expiresAt).catch(error => {
      console.warn('Unable to write persistent API cache:', error)
    })
    return value
  }).catch(error => {
    if (responseCache.get(key) === entry) responseCache.delete(key)
    throw error
  })
  responseCache.set(key, entry)
  return entry.promise
}

function parseCsvRows(csv) {
  const rows = []
  let row = []
  let cell = ''
  let isQuoted = false

  for (let index = 0; index < csv.length; index++) {
    const character = csv[index]
    if (character === '"') {
      if (isQuoted && csv[index + 1] === '"') {
        cell += '"'
        index++
      } else {
        isQuoted = !isQuoted
      }
    } else if (character === ',' && !isQuoted) {
      row.push(cell)
      cell = ''
    } else if ((character === '\n' || character === '\r') && !isQuoted) {
      if (character === '\r' && csv[index + 1] === '\n') index++
      row.push(cell)
      if (row.some(value => value.trim())) rows.push(row)
      row = []
      cell = ''
    } else {
      cell += character
    }
  }

  if (isQuoted) throw new Error('Invalid sheet CSV')
  if (cell || row.length) {
    row.push(cell)
    if (row.some(value => value.trim())) rows.push(row)
  }
  return rows
}

function parseSheetDate(value) {
  const match = value.replace(/\u00a0/g, ' ').trim().match(/^(\d{1,2})\s+([A-Za-z]{3})\s+(\d{4})$/)
  if (!match) return null

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']
  const month = months.findIndex(name => name.toLowerCase() === match[2].toLowerCase())
  if (month < 0) return null

  const date = new Date(Date.UTC(Number(match[3]), month, Number(match[1])))
  return date.getUTCDate() === Number(match[1]) ? date.getTime() : null
}

function parseSheetDuration(value) {
  const match = value.trim().match(/^(\d+):([0-5]?\d):([0-5]?\d)$/)
  if (!match) return null
  return (Number(match[1]) * 3600 + Number(match[2]) * 60 + Number(match[3])) * 1000
}

async function fetchProgressionSheetRows() {
  const response = await fetch(progressionSheetUrl)
  if (!response.ok) throw new Error(`Progression sheet error (${response.status})`)

  const rows = parseCsvRows(await response.text())
  const headers = rows.shift()?.map(value => value.trim())
  if (!headers) throw new Error('Invalid progression sheet response')

  const columns = Object.fromEntries(['Date', 'Runner', 'IGT', 'Link', 'Status'].map(name => [
    name,
    headers.indexOf(name)
  ]))
  if (Object.values(columns).some(index => index < 0)) {
    throw new Error('Invalid progression sheet columns')
  }

  return { rows, columns }
}

function parseProgressionRecord(row, columns) {
  const timestamp = parseSheetDate(row[columns.Date] ?? '')
  const time = parseSheetDuration(row[columns.IGT] ?? '')
  if (timestamp === null || time === null) {
    throw new Error('Invalid run in progression sheet')
  }
  return {
    timestamp,
    time,
    link: row[columns.Link]?.trim() ?? '',
    status: row[columns.Status]?.trim() || 'Unknown'
  }
}

export async function fetchPlayerProgression(nickname) {
  const { rows, columns } = await fetchProgressionSheetRows()
  const requestedPlayer = nickname.trim().toLowerCase()
  const requestedPlayers = await getMappedPlayerNames(requestedPlayer)
  let bestTime = Infinity
  return rows
    .filter(row => requestedPlayers.has(row[columns.Runner]?.trim().toLowerCase()))
    .map(row => parseProgressionRecord(row, columns))
    .sort((a, b) => a.timestamp - b.timestamp)
    .filter(record => {
      if (record.time >= bestTime) return false
      bestTime = record.time
      return true
    })
}

export async function fetchWorldRecordProgression() {
  const { rows, columns } = await fetchProgressionSheetRows()
  const records = rows
    .filter(row => row[columns.Runner]?.trim())
    .map(row => ({
      ...parseProgressionRecord(row, columns),
      runner: row[columns.Runner].trim()
    }))
    .sort((a, b) => a.timestamp - b.timestamp || a.time - b.time)

  const bestRecordByDate = new Map()
  for (const record of records) {
    const bestForDate = bestRecordByDate.get(record.timestamp)
    if (!bestForDate || record.time < bestForDate.time) {
      bestRecordByDate.set(record.timestamp, record)
    }
  }

  let bestTime = Infinity
  return [...bestRecordByDate.values()].filter(record => {
    if (record.time >= bestTime) return false
    bestTime = record.time
    return true
  })
}

/* Calling the Paceman API */
export async function fetchDataPacemanApi(days = 9999) {
  if (![1, 7, 30, 9999].includes(days)) {
    throw new Error('Invalid Paceman AA period')
  }

  return getCachedRequest(`paceman:all-data:${days}`, async () => {
    const requestUrl = `/api/paceman/all-data?days=${days}`
    console.info(`[api:frontend] GET ${requestUrl}`)
    const response = await fetch(requestUrl)
    if (!response.ok) throw new Error(`Paceman backend API error (${response.status})`)
    const payload = await response.json()
    if (payload?.days !== days || !Array.isArray(payload.data)) {
      throw new Error('Invalid Paceman backend AA data response')
    }
    return payload.data
  })
}

export async function fetchRecentGlobalCompletions() {
  for (const days of [1, 7, 30, 9999]) {
    const data = await fetchDataPacemanApi(days)
    const completions = data
      .filter(run =>
        typeof run?.nickname === 'string' &&
        run.nickname.trim() &&
        Number.isFinite(run?.finish) &&
        run.finish > 0 &&
        Number.isFinite(Date.parse(run?.insertTime))
      )
      .sort((left, right) => Date.parse(right.insertTime) - Date.parse(left.insertTime))
      .slice(0, 3)

    if (completions.length === 3 || days === 9999) return completions
  }

  return []
}

export async function fetchGlobalCompletionsPage(cursor = null) {
  const params = new URLSearchParams({ limit: '100' })
  if (cursor) {
    params.set('beforeLastUpdated', String(cursor.lastUpdated))
    params.set('beforeUuid', cursor.uuid)
    params.set('beforeId', String(cursor.id))
  }
  const requestUrl = `/api/completions?${params}`
  const cacheKey = `paceman:global-completions:${JSON.stringify(cursor)}`

  return getCachedRequest(cacheKey, async () => {
    console.info(`[api:frontend] GET ${requestUrl}`)
    const response = await fetch(requestUrl)
    if (!response.ok) throw new Error(`Global completions API error (${response.status})`)
    const payload = await response.json()
    if (
      !Array.isArray(payload?.runs) ||
      !(payload.total === null || Number.isInteger(payload.total) && payload.total >= 0) ||
      !(payload.nextCursor === null || (
        Number.isSafeInteger(payload.nextCursor?.lastUpdated) &&
        typeof payload.nextCursor?.uuid === 'string' &&
        payload.nextCursor.uuid.trim() &&
        Number.isInteger(payload.nextCursor?.id) &&
        payload.nextCursor.id >= 0
      ))
    ) {
      throw new Error('Invalid global completions response')
    }

    const runs = payload.runs.map(run => {
      if (
        !run ||
        typeof run !== 'object' ||
        typeof run.nickname !== 'string' ||
        !run.nickname.trim() ||
        typeof run.insertTime !== 'string' ||
        !Number.isFinite(Date.parse(run.insertTime)) ||
        !Number.isFinite(run.finish) ||
        run.finish <= 0 ||
        !Number.isSafeInteger(run.lastUpdated) ||
        typeof run.uuid !== 'string' ||
        !Number.isInteger(run.id)
      ) {
        throw new Error('Invalid global completion run')
      }
      return run
    })

    return {
      runs,
      total: payload.total,
      nextCursor: payload.nextCursor
    }
  })
}

const splitCountDefinitions = [
  { key: 'nether', label: 'Nether' },
  { key: 'bastion', label: 'Bastion' },
  { key: 'fortress', label: 'Fortress' },
  { key: 'stronghold', label: 'Stronghold' },
  { key: 'end', label: 'End' },
  { key: 'elytra', label: 'Elytra' },
  { key: 'credits', label: 'Credits' },
  { key: 'finish', label: 'Completion' }
]

export async function fetchGlobalSplitCounts(days = 1, now = Date.now()) {
  if (![1, 7, 30, 9999].includes(days)) {
    throw new Error('Invalid Paceman AA period')
  }

  if (days === 9999) {
    return getCachedRequest('rankings:global-split-counts:9999', async () => {
      const requestUrl = '/api/split-counts?days=9999'
      console.info(`[api:frontend] GET ${requestUrl}`)
      const response = await fetch(requestUrl)
      if (!response.ok) throw new Error(`All-time split counts API error (${response.status})`)
      const payload = await response.json()
      if (
        payload?.days !== 9999 ||
        typeof payload.updatedAt !== 'string' ||
        !Number.isFinite(Date.parse(payload.updatedAt)) ||
        !payload.counts ||
        typeof payload.counts !== 'object' ||
        Array.isArray(payload.counts)
      ) {
        throw new Error('Invalid all-time split counts response')
      }

      return splitCountDefinitions.map(({ key, label }) => {
        const count = payload.counts[key]
        if (!Number.isInteger(count) || count < 0) {
          throw new Error(`Invalid all-time ${key} count`)
        }
        return { key, label, count }
      })
    })
  }

  const runs = await fetchDataPacemanApi(days)
  return getGlobalSplitCounts(runs, days, now)
}

export function getGlobalSplitCounts(runs, days = 1, now = Date.now()) {
  if (![1, 7, 30, 9999].includes(days)) {
    throw new Error('Invalid Paceman AA period')
  }
  const cutoff = now - 24 * 60 * 60 * 1000 * days
  const splitCounts = splitCountDefinitions.map(split => ({ ...split, count: 0 }))

  for (const run of runs) {
    const timestamp = Date.parse(run?.insertTime)
    if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > now) continue

    if (Number.isFinite(run.finish) && run.finish > 0) {
      splitCounts[7].count++
    }

    if (!hasReachedNetherOrEnd(run)) continue

    for (const split of splitCounts.slice(0, 7)) {
      if (Number.isFinite(run[split.key]) && run[split.key] > 0) split.count++
    }
  }

  return splitCounts
}

async function fetchAllTimeGlobalSplitLeaders() {
  return getCachedRequest('rankings:global-split-leaders:9999', async () => {
    const requestUrl = '/api/split-leaders?days=9999'
    console.info(`[api:frontend] GET ${requestUrl}`)
    const response = await fetch(requestUrl)
    if (!response.ok) throw new Error(`All-time split leaders API error (${response.status})`)
    const payload = await response.json()
    if (
      payload?.days !== 9999 ||
      typeof payload.updatedAt !== 'string' ||
      !Number.isFinite(Date.parse(payload.updatedAt)) ||
      !payload.leaders ||
      typeof payload.leaders !== 'object' ||
      Array.isArray(payload.leaders)
    ) {
      throw new Error('Invalid all-time split leaders response')
    }

    return splitCountDefinitions.map(({ key, label }) => {
      const leader = payload.leaders[key]
      if (!leader || typeof leader !== 'object') {
        throw new Error(`Invalid all-time ${key} leaders`)
      }
      const { most, average, fastest } = leader
      if (
        (most !== null && (
          typeof most?.nickname !== 'string' || !most.nickname.trim() ||
          !Number.isInteger(most.count) || most.count < 1
        )) ||
        (average !== null && (
          typeof average?.nickname !== 'string' || !average.nickname.trim() ||
          !Number.isFinite(average.average) || average.average <= 0 ||
          !Number.isInteger(average.count) || average.count < 1
        )) ||
        (fastest !== null && (
          typeof fastest?.nickname !== 'string' || !fastest.nickname.trim() ||
          !Number.isFinite(fastest.time) || fastest.time <= 0
        ))
      ) {
        throw new Error(`Invalid all-time ${key} leader values`)
      }
      return { key, label, most, average, fastest }
    })
  })
}

function getSplitPeriodCutoff(days, now) {
  if (![1, 7, 30].includes(days)) throw new Error('Invalid Paceman AA period')
  return now - 24 * 60 * 60 * 1000 * days
}

export async function fetchTopGlobalSplitRunners(days = 1, now = Date.now()) {
  if (days === 9999) {
    const leaders = await fetchAllTimeGlobalSplitLeaders()
    return leaders.map(({ key, label, most }) => ({
      key,
      label,
      count: most?.count ?? 0,
      nickname: most?.nickname ?? null
    }))
  }
  const runs = await fetchDataPacemanApi(days)
  return getTopGlobalSplitRunners(runs, days, now)
}

export function getTopGlobalSplitRunners(runs, days = 1, now = Date.now()) {
  const cutoff = getSplitPeriodCutoff(days, now)
  const runnerCountsBySplit = new Map(
    splitCountDefinitions.map(split => [split.key, new Map()])
  )

  for (const run of runs) {
    const timestamp = Date.parse(run?.insertTime)
    const nickname = typeof run?.nickname === 'string' ? run.nickname.trim() : ''
    if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > now || !nickname) continue

    const runnerKey = nickname.toLowerCase()
    const increment = splitKey => {
      const runnerCounts = runnerCountsBySplit.get(splitKey)
      const current = runnerCounts.get(runnerKey)
      runnerCounts.set(runnerKey, {
        nickname: current?.nickname ?? nickname,
        count: (current?.count ?? 0) + 1
      })
    }

    if (Number.isFinite(run.finish) && run.finish > 0) increment('finish')
    if (!hasReachedNetherOrEnd(run)) continue

    for (const split of splitCountDefinitions.slice(0, 7)) {
      if (Number.isFinite(run[split.key]) && run[split.key] > 0) increment(split.key)
    }
  }

  return splitCountDefinitions.map(split => {
    const runners = runnerCountsBySplit.get(split.key)
    const topRunner = [...runners.values()].reduce(
      (top, runner) => !top || runner.count > top.count ? runner : top,
      null
    )
    return {
      ...split,
      count: topRunner?.count ?? 0,
      nickname: topRunner?.nickname ?? null
    }
  })
}

export async function fetchBestGlobalAverageSplits(days = 1, now = Date.now()) {
  if (days === 9999) {
    const leaders = await fetchAllTimeGlobalSplitLeaders()
    return leaders.map(({ key, label, average }) => ({
      key,
      label,
      nickname: average?.nickname ?? null,
      average: average?.average ?? null,
      count: average?.count ?? 0
    }))
  }
  const runs = await fetchDataPacemanApi(days)
  return getBestGlobalAverageSplits(runs, days, now)
}

export function getBestGlobalAverageSplits(runs, days = 1, now = Date.now()) {
  const cutoff = getSplitPeriodCutoff(days, now)
  const runnerStatsBySplit = new Map(
    splitCountDefinitions.map(split => [split.key, new Map()])
  )

  for (const run of runs) {
    const timestamp = Date.parse(run?.insertTime)
    const nickname = typeof run?.nickname === 'string' ? run.nickname.trim() : ''
    if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > now || !nickname) continue

    const runnerKey = nickname.toLowerCase()
    const addTime = (splitKey, time) => {
      const runnerStats = runnerStatsBySplit.get(splitKey)
      const current = runnerStats.get(runnerKey)
      runnerStats.set(runnerKey, {
        nickname: current?.nickname ?? nickname,
        sum: (current?.sum ?? 0) + time,
        count: (current?.count ?? 0) + 1
      })
    }

    if (Number.isFinite(run.finish) && run.finish > 0) addTime('finish', run.finish)
    if (!hasReachedNetherOrEnd(run)) continue

    for (const split of splitCountDefinitions.slice(0, 7)) {
      if (Number.isFinite(run[split.key]) && run[split.key] > 0) {
        addTime(split.key, run[split.key])
      }
    }
  }

  return splitCountDefinitions.map(split => {
    const runners = [...runnerStatsBySplit.get(split.key).values()]
      .map(runner => ({ ...runner, average: runner.sum / runner.count }))
      .sort((left, right) =>
        left.average - right.average ||
        left.nickname.toLowerCase().localeCompare(right.nickname.toLowerCase())
      )
    const bestRunner = runners[0]
    return {
      ...split,
      nickname: bestRunner?.nickname ?? null,
      average: bestRunner?.average ?? null,
      count: bestRunner?.count ?? 0
    }
  })
}

export async function fetchFastestGlobalSplits(days = 1, now = Date.now()) {
  if (days === 9999) {
    const leaders = await fetchAllTimeGlobalSplitLeaders()
    return leaders.map(({ key, label, fastest }) => ({
      key,
      label,
      nickname: fastest?.nickname ?? null,
      time: fastest?.time ?? null
    }))
  }
  const runs = await fetchDataPacemanApi(days)
  return getFastestGlobalSplits(runs, days, now)
}

export function getFastestGlobalSplits(runs, days = 1, now = Date.now()) {
  const cutoff = getSplitPeriodCutoff(days, now)
  const fastestBySplit = new Map(splitCountDefinitions.map(split => [split.key, null]))

  for (const run of runs) {
    const timestamp = Date.parse(run?.insertTime)
    const nickname = typeof run?.nickname === 'string' ? run.nickname.trim() : ''
    if (!Number.isFinite(timestamp) || timestamp < cutoff || timestamp > now || !nickname) continue

    const updateFastest = (splitKey, time) => {
      if (!Number.isFinite(time) || time <= 0) return
      const current = fastestBySplit.get(splitKey)
      if (!current || time < current.time) {
        fastestBySplit.set(splitKey, { nickname, time })
      }
    }

    updateFastest('finish', run.finish)
    if (!hasReachedNetherOrEnd(run)) continue
    for (const split of splitCountDefinitions.slice(0, 7)) {
      updateFastest(split.key, run[split.key])
    }
  }

  return splitCountDefinitions.map(split => {
    const fastest = fastestBySplit.get(split.key)
    return {
      ...split,
      nickname: fastest?.nickname ?? null,
      time: fastest?.time ?? null
    }
  })
}

export async function fetchGlobalStatsSnapshot(days = 1) {
  if (![1, 7, 30, 9999].includes(days)) {
    throw new Error('Invalid global stats period')
  }

  return getCachedRequest(`rankings:global-stats:${days}`, async () => {
    const requestUrl = `/api/global-stats?days=${days}`
    console.info(`[api:frontend] GET ${requestUrl}`)
    const response = await fetch(requestUrl)
    if (!response.ok) throw new Error(`Global stats API error (${response.status})`)
    const payload = await response.json()
    if (
      payload?.days !== days ||
      typeof payload.updatedAt !== 'string' ||
      !Number.isFinite(Date.parse(payload.updatedAt)) ||
      !Array.isArray(payload.players)
    ) {
      throw new Error('Invalid global stats response')
    }

    for (const player of payload.players) {
      const validStats = stats =>
        stats &&
        typeof stats === 'object' &&
        !Array.isArray(stats) &&
        Number.isFinite(stats.counter) &&
        stats.counter >= 0 &&
        ['avg', 'fastest', 'conversion'].every(field =>
          stats[field] === undefined || Number.isFinite(stats[field])
        )
      if (
        typeof player?.nickname !== 'string' ||
        !player.nickname.trim() ||
        !validStats(player.completions) ||
        !player.splits ||
        typeof player.splits !== 'object' ||
        Array.isArray(player.splits) ||
        splitCountDefinitions.slice(0, 7).some(({ key }) => !validStats(player.splits[key]))
      ) {
        throw new Error('Invalid global stats player data')
      }
    }
    return payload
  })
}

export function getGlobalStatsLeaderboards(players) {
  if (!Array.isArray(players)) throw new Error('Invalid global stats players')
  const cards = []
  const splitPlayers = players.filter(player => typeof player?.nickname === 'string' && player.nickname.trim())
  for (const [splitIndex, split] of splitCountDefinitions.entries()) {
    const countTitle = split.key === 'finish'
      ? 'Completions'
      : split.key === 'credits' ? 'End Exits' : `${split.label} Enters`
    const averageTitle = split.key === 'finish'
      ? 'Completion Average'
      : split.key === 'credits'
        ? 'End Exit Average'
        : split.key === 'end' ? 'End Enter Average' : `${split.label} Average`
    const fastestTitle = split.key === 'finish'
      ? 'Fastest Completion'
      : split.key === 'credits'
        ? 'Fastest End Exit'
        : split.key === 'end' ? 'Fastest End Enter' : `Fastest ${split.label}`
    const getStats = player => split.key === 'finish'
      ? player.completions
      : player.splits?.[split.key]
    const countEntries = splitPlayers
      .map(player => ({
        nickname: player.nickname,
        value: getStats(player)?.counter,
        sampleSize: getStats(player)?.counter
      }))
      .filter(entry => Number.isFinite(entry.value) && entry.value > 0)
      .sort((left, right) =>
        right.value - left.value ||
        left.nickname.toLowerCase().localeCompare(right.nickname.toLowerCase())
      )
    const averageEntries = splitPlayers
      .map(player => ({
        nickname: player.nickname,
        value: getStats(player)?.avg,
        sampleSize: getStats(player)?.counter
      }))
      .filter(entry => Number.isFinite(entry.value) && entry.value > 0)
      .sort((left, right) =>
        left.value - right.value ||
        left.nickname.toLowerCase().localeCompare(right.nickname.toLowerCase())
      )
    const fastestEntries = splitPlayers
      .map(player => ({
        nickname: player.nickname,
        value: getStats(player)?.fastest,
        sampleSize: getStats(player)?.counter
      }))
      .filter(entry => Number.isFinite(entry.value) && entry.value > 0)
      .sort((left, right) =>
        left.value - right.value ||
        left.nickname.toLowerCase().localeCompare(right.nickname.toLowerCase())
      )

    if (splitIndex > 0) {
      const previousKey = splitCountDefinitions[splitIndex - 1].key
      const conversionEntries = splitPlayers
        .map(player => {
          const stats = getStats(player)
          const previousCount = player.splits?.[previousKey]?.counter
          return Number.isFinite(stats?.conversion) && Number.isFinite(previousCount) && previousCount > 0
            ? {
                nickname: player.nickname,
                value: stats.conversion,
                sampleSize: stats.counter,
                baseSampleSize: previousCount
              }
            : null
        })
        .filter(Boolean)
        .sort((left, right) =>
          right.value - left.value ||
          left.nickname.toLowerCase().localeCompare(right.nickname.toLowerCase())
        )
      cards.push({
        key: `${split.key}-conversion`,
        title: `${split.key === 'finish' ? 'Completion' : split.key === 'credits' ? 'End Exit' : split.key === 'end' ? 'End Enter' : split.label} Conversion`,
        metric: 'conversion',
        entries: conversionEntries
      })
    }

    cards.push(
      { key: `${split.key}-count`, title: countTitle, metric: 'count', entries: countEntries },
      { key: `${split.key}-average`, title: averageTitle, metric: 'average', entries: averageEntries },
      { key: `${split.key}-fastest`, title: fastestTitle, metric: 'fastest', entries: fastestEntries }
    )
  }
  return cards
}

export async function fetchSharedSplitStats(nickname, day) {
  const params = new URLSearchParams({ nickname, days: String(day) })
  const requestUrl = `/api/player?${params}`
  console.info(`[api:frontend] GET ${requestUrl}`)
  const response = await fetch(requestUrl, {
    signal: AbortSignal.timeout(8_000)
  })
  if (!response.ok) throw new Error(`Shared AA rankings API error (${response.status})`)
  const payload = await response.json()
  if (
    payload?.days !== day ||
    typeof payload.updatedAt !== 'string' ||
    !Number.isFinite(Date.parse(payload.updatedAt)) ||
    !payload.stats ||
    typeof payload.stats !== 'object' ||
    Array.isArray(payload.stats) ||
    !payload.completionStats ||
    typeof payload.completionStats !== 'object' ||
    Array.isArray(payload.completionStats) ||
    !payload.segments ||
    typeof payload.segments !== 'object' ||
    Array.isArray(payload.segments)
  ) {
    throw new Error('Invalid shared AA rankings response')
  }
  for (const stats of Object.values(payload.stats)) {
    if (
      !stats ||
      !Number.isFinite(stats.counter) ||
      stats.counter < 0 ||
      ['avg', 'fastest', 'conversion'].some(field =>
        stats[field] !== undefined && !Number.isFinite(stats[field])
      ) ||
      ['lbAvg', 'lbFastest', 'lbCounter', 'lbConversion'].some(field =>
        stats[field] !== undefined && (!Number.isInteger(stats[field]) || stats[field] < 1)
      )
    ) {
      throw new Error('Invalid shared AA split statistics')
    }
  }
  for (const stats of Object.values(payload.segments)) {
    if (
      !stats ||
      !Number.isFinite(stats.counter) ||
      stats.counter < 0 ||
      ['avg', 'fastest', 'conversion'].some(field =>
        stats[field] !== undefined && !Number.isFinite(stats[field])
      ) ||
      ['lbAvg', 'lbFastest', 'lbCounter', 'lbConversion'].some(field =>
        stats[field] !== undefined && (!Number.isInteger(stats[field]) || stats[field] < 1)
      )
    ) {
      throw new Error('Invalid shared AA segment statistics')
    }
  }
  const completionStats = payload.completionStats
  if (
    !Number.isFinite(completionStats.counter) ||
    completionStats.counter < 0 ||
    ['avg', 'fastest', 'conversion'].some(field =>
      completionStats[field] !== undefined && !Number.isFinite(completionStats[field])
    ) ||
    ['lbAvg', 'lbFastest', 'lbCounter', 'lbConversion'].some(field =>
      completionStats[field] !== undefined &&
      (!Number.isInteger(completionStats[field]) || completionStats[field] < 1)
    )
  ) {
    throw new Error('Invalid shared AA completion statistics')
  }
  return payload
}

export async function fetchPlayerRunHistory(nickname) {
  const requestedNickname = nickname.trim().toLowerCase()
  const rows = await getCachedRequest(`paceman:player-runs:${requestedNickname}`, async () => {
    const params = new URLSearchParams({ nickname })
    const requestUrl = `/api/paceman/player-runs?${params}`
    console.info(`[api:frontend] GET ${requestUrl}`)
    const response = await fetch(requestUrl)
    if (!response.ok) throw new Error(`Paceman backend history API error (${response.status})`)
    const payload = await response.json()
    if (!Array.isArray(payload?.runs)) {
      throw new Error('Invalid Paceman backend run history response')
    }
    return payload.runs.map(run => {
      if (
        !run ||
        typeof run !== 'object' ||
        typeof run.insertTime !== 'string' ||
        !Number.isFinite(Date.parse(run.insertTime))
      ) {
        throw new Error('Invalid Paceman backend run timestamp')
      }
      return run
    })
  })

  return rows.map(run => ({
    ...run,
    nickname
  }))
}

/* Trimming the data to only get the runs played X days ago */
export async function sanitizeData(data, day) {
  const now = new Date()
  const xDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000 * day)

  const res = []
  data.forEach(runObject => {
    if (hasReachedNetherOrEnd(runObject) && runObject.insertTime >= xDayAgo.toISOString()) {
      res.push(runObject)
    }
  });

  return res
}

async function fetchLeaderboardRunnerMappings() {
  return getCachedRequest('leaderboard:runner-mappings:v4', async () => {
    const response = await fetch(leaderboardRunnersSheetUrl)
    if (!response.ok) throw new Error(`Leaderboard runners sheet error (${response.status})`)

    const rows = parseCsvRows(await response.text())
    const headers = rows.shift()?.map(value => value.trim())
    const normalizeHeader = value => value.replace(/^\uFEFF/, '').trim().toLowerCase()
    if (
      !headers ||
      normalizeHeader(headers[0] ?? '') !== 'input api toto' ||
      normalizeHeader(headers[2] ?? '') !== 'uuid'
    ) {
      throw new Error('Invalid leaderboard runners sheet columns')
    }

    const uuidByName = new Map()
    const currentNamesByUuid = new Map()
    for (const row of rows) {
      const apiName = row[0]?.trim()
      const currentName = row[1]?.trim()
      const uuid = row[2]?.trim()
      if (!apiName || !uuid) throw new Error('Invalid runner in leaderboard runners sheet')
      if (!/^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(uuid)) {
        throw new Error('Invalid runner UUID in leaderboard runners sheet')
      }
      const normalizedUuid = uuid.toLowerCase()
      uuidByName.set(apiName.toLowerCase(), normalizedUuid)
      if (currentName) {
        uuidByName.set(currentName.toLowerCase(), normalizedUuid)
        currentNamesByUuid.set(normalizedUuid, currentName)
      }
    }
    return { uuidByName, currentNamesByUuid }
  })
}

async function getMappedPlayerNames(nickname) {
  const runnerMappings = await fetchLeaderboardRunnerMappings()
  const uuid = runnerMappings.uuidByName.get(nickname.trim().toLowerCase())
  if (!uuid) return new Set([nickname.trim().toLowerCase()])
  return new Set([...runnerMappings.uuidByName]
    .filter(([, mappedUuid]) => mappedUuid === uuid)
    .map(([name]) => name))
}

async function fetchPacemanCurrentNames(nicknames) {
  const uniqueNicknames = [...new Map(
    nicknames.map(nickname => [nickname.trim().toLowerCase(), nickname.trim()])
  ).values()]
  const batches = []
  for (let index = 0; index < uniqueNicknames.length; index += leaderboardPlayerNameBatchSize) {
    batches.push(uniqueNicknames.slice(index, index + leaderboardPlayerNameBatchSize))
  }

  const resolvedBatches = await Promise.all(batches.map(batch => {
    const cacheKey = `leaderboard:paceman-player-names:${batch.join(',')}`
    return getCachedRequest(cacheKey, async () => {
      const params = new URLSearchParams({ names: batch.join(',') })
      const response = await fetch(`/api/paceman/players?${params}`)
      if (!response.ok) throw new Error(`Paceman player names API error (${response.status})`)
      const data = await response.json()
      if (!Array.isArray(data.players) || data.players.length !== batch.length) {
        throw new Error('Invalid Paceman player names API response')
      }

      return data.players.map((player, index) => {
        if (
          player?.requestedName !== batch[index] ||
          (player.currentName !== null &&
            (typeof player.currentName !== 'string' || !player.currentName.trim()))
        ) {
          throw new Error('Invalid Paceman player name')
        }
        return player
      })
    })
  }))

  return new Map(resolvedBatches.flat().flatMap(player =>
    player.currentName
      ? [[player.requestedName.toLowerCase(), player.currentName]]
      : []
  ))
}

async function fetchLeaderboardSheetRuns(board) {
  const sheetUrl = board === 'aa'
    ? leaderboardAaSheetUrl
    : leaderboardThunderlessSheetUrl
  const response = await fetch(sheetUrl)
  if (!response.ok) throw new Error(`Leaderboard sheet error (${response.status})`)

  const rows = parseCsvRows(await response.text())
  const normalizeHeader = value => value.replace(/^\uFEFF/, '').trim().toLowerCase()
  const headerIndex = rows.findIndex(row => {
    const headers = row.map(normalizeHeader)
    return headers.includes('#') &&
      headers.includes('runner') &&
      headers.includes('igt') &&
      headers.includes('date') &&
      (board !== 'thunderless' || headers.includes('thunder?'))
  })
  if (headerIndex < 0) throw new Error('Invalid leaderboard sheet columns')

  const headers = rows[headerIndex].map(normalizeHeader)
  const rankIndex = headers.indexOf('#')
  const runnerIndex = headers.indexOf('runner')
  const igtIndex = headers.indexOf('igt')
  const dateIndex = headers.indexOf('date')
  const thunderIndex = headers.indexOf('thunder?')
  const runs = []
  for (const row of rows.slice(headerIndex + 1)) {
    const nickname = row[runnerIndex]?.trim()
    if (!nickname) continue
    if (board === 'thunderless' && row[thunderIndex]?.trim().toLowerCase() !== 'less') continue

    const sourcePlace = Number(row[rankIndex])
    const completionTime = row[igtIndex]?.trim()
    const date = row[dateIndex]?.trim()
    if (!Number.isInteger(sourcePlace) || sourcePlace < 1 || !completionTime || !date) {
      throw new Error(`Invalid leaderboard entry for runner "${nickname}"`)
    }
    runs.push({ sourcePlace, nickname, completionTime, date })
  }

  runs.sort((a, b) => a.sourcePlace - b.sourcePlace)
  return runs.map((run, index) => ({
    place: board === 'thunderless' ? index + 1 : run.sourcePlace,
    players: [run.nickname],
    completionTime: run.completionTime,
    date: run.date
  }))
}

async function fetchCooperativeLeaderboardRuns(board) {
  const tab = cooperativeLeaderboardTabs.find(candidate => candidate.value === board)
  if (!tab) throw new Error('Invalid leaderboard board')

  const sheetUrl = `https://docs.google.com/spreadsheets/d/${cooperativeLeaderboardSpreadsheetId}/gviz/tq?tqx=out:csv&gid=${tab.gid}`
  const response = await fetch(sheetUrl)
  if (!response.ok) throw new Error(`Cooperative leaderboard sheet error (${response.status})`)

  const rows = parseCsvRows(await response.text())
  const headers = rows.shift()?.map(value => value.trim().replace(/^\uFEFF/, '').toLowerCase())
  if (headers?.[0] !== '#' || headers[1] !== 'rta' || headers[2] !== 'date' || headers[3] !== 'players') {
    throw new Error('Invalid cooperative leaderboard sheet columns')
  }

  const runs = []
  let currentRun = null
  const finishCurrentRun = () => {
    if (!currentRun) return
    if (currentRun.players.length === 0) {
      console.warn(`Skipping cooperative leaderboard entry #${currentRun.place} with no runners`)
      return
    }
    runs.push(currentRun)
  }

  for (const row of rows) {
    const rawPlace = row[0]?.trim()
    if (rawPlace) {
      finishCurrentRun()
      const place = Number(rawPlace)
      const completionTime = row[1]?.trim()
      const date = row[2]?.trim()
      if (!Number.isInteger(place) || place < 1 || !completionTime || !date) {
        throw new Error('Invalid cooperative leaderboard entry')
      }
      currentRun = { place, completionTime, date, players: [] }
    }

    if (!currentRun) continue
    for (const column of tab.playerColumns) {
      const nickname = row[column]?.trim()
      if (nickname) currentRun.players.push(nickname)
    }
  }
  finishCurrentRun()
  return runs
}

export async function getAllLeaderboardData(board = 'aa') {
  const runs = ['aa', 'thunderless'].includes(board)
    ? await fetchLeaderboardSheetRuns(board)
    : await fetchCooperativeLeaderboardRuns(board)

  const nicknames = [...new Set(runs.flatMap(run => run.players))]
  const runnerMappings = await fetchLeaderboardRunnerMappings()
  const pacemanNicknames = nicknames.filter(nickname => {
    const uuid = runnerMappings.uuidByName.get(nickname.trim().toLowerCase())
    return !uuid || !runnerMappings.currentNamesByUuid.get(uuid)
  })
  const currentNames = await fetchPacemanCurrentNames(pacemanNicknames)
  return runs.map(run => ({
    ...run,
    players: run.players.map(player => {
      const requestedName = player.trim().toLowerCase()
      const uuid = runnerMappings.uuidByName.get(requestedName)
      const sheetCurrentName = uuid
        ? runnerMappings.currentNamesByUuid.get(uuid)
        : undefined
      return sheetCurrentName ?? currentNames.get(requestedName) ?? player
    })
  }))
}

export async function getDataLeaderboardByPlayer(nickname) {
  const requestedPlayers = await getMappedPlayerNames(nickname)
  const runs = await fetchLeaderboardSheetRuns('aa')
  const matchingResult = runs.find(run =>
    run.players.some(player => requestedPlayers.has(player.trim().toLowerCase()))
  )
  if (!matchingResult) return null

  return {
    place: matchingResult.place,
    completionTime: matchingResult.completionTime
  }
}

export async function getMinecraftProfileName(nickname) {
  const response = await fetch(`/minecraft-api/minecraft/profile/lookup/name/${encodeURIComponent(nickname)}`)
  if (!response.ok) throw new Error(`Minecraft profile API error (${response.status})`)
  const profile = await response.json()
  if (typeof profile.name !== 'string' || !profile.name.trim()) {
    throw new Error('Invalid Minecraft profile API response')
  }
  return profile.name
}

export function getRunnerHeadUrl(nickname) {
  return `https://mcsr-game.com/helm/${encodeURIComponent(nickname)}/64.png`
}

////// FUNCTIONS TO MAKE THE GRAPHS

/* Build per-player split statistics; comparative ranks come from the shared ranking service. */
export function getPlayerDataByDay(data, day, nickname = '') {
  const splits = ['nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits']
  const requestedPlayer = nickname.trim().toLowerCase()
  const now = new Date()
  const xDayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000 * day)
  const cutoff = xDayAgo.toISOString()

  const playersStats = {}
  const playersSplit = {}
  data.forEach(run => {
    const player = run.nickname.toLowerCase()
    if (!Object.prototype.hasOwnProperty.call(playersStats, player)) {
      playersStats[player] = {}
      splits.forEach(split => {
        playersStats[player][split] = { sum: 0, fastest: Infinity, counter: 0 }
      })
    }
    if (player === requestedPlayer && !Object.prototype.hasOwnProperty.call(playersSplit, player)) {
      playersSplit[player] = []
      splits.forEach(split => {
        playersSplit[player][split] = { run: [] }
      })
    }

    if (!(hasReachedNetherOrEnd(run) && run.insertTime >= cutoff)) return

    splits.forEach(split => {
      const time = run[split]
      if (!Number.isFinite(time) || time <= 0) return

      if (player === requestedPlayer) playersSplit[player][split].run.push(time)
      const stats = playersStats[player][split]
      stats.sum += time
      stats.fastest = Math.min(stats.fastest, time)
      stats.counter++
    })
  })

  for (const [player, playerStats] of Object.entries(playersStats)) {
    splits.forEach(split => {
      const stats = playerStats[split]
      if (stats.counter > 0) {
        stats.avg = stats.sum / stats.counter
        if (player === requestedPlayer) {
          Object.assign(playersSplit[player][split], {
            fastest: stats.fastest,
            avg: stats.avg,
            counter: stats.counter
          })
        }
      }
    })
  }

  return [playersSplit, {}, {}, {}, {}]
}

export function getPlayerCompletionStatsByDay(data, day, now = Date.now()) {
  const cutoff = now - 24 * 60 * 60 * 1000 * day
  const finishTimes = data
    .filter(run => {
      const timestamp = Date.parse(run?.insertTime)
      return Number.isFinite(timestamp) &&
        timestamp >= cutoff &&
        Number.isFinite(run?.finish) &&
        run.finish > 0
    })
    .map(run => run.finish)

  return {
    counter: finishTimes.length,
    fastest: finishTimes.length ? Math.min(...finishTimes) : undefined,
    avg: finishTimes.length
      ? finishTimes.reduce((total, time) => total + time, 0) / finishTimes.length
      : undefined
  }
}

/* Trimming the advanced datas */
export function trimAllDataByPlayerId(datas, id) {
  /* Defining player's properties */
  const nickname = id
  id = id.trim().toLowerCase()

  const dataPlayer = []
  // Pathing the raw datas
  for (const [player, playerData] of Object.entries(datas[0])) {
    // Only getting the right player's data
    if (player == id) {
      // Accessing each split's data
      for (const [split, splitData] of Object.entries(playerData)) {
        dataPlayer[split] = splitData
      }
    }
  }

  // Somehow sanitazing the final object because js sucks or im bad idk
  const data = Object.fromEntries([
    'nether',
    'bastion',
    'fortress',
    'stronghold',
    'end',
    'elytra',
    'credits'
  ].map(split => [
    split,
    dataPlayer[split] ?? { sum: 0, avg: undefined, fastest: undefined, counter: 0 }
  ]))
  return {
    nickname,
    data
  }
}

export function getPlayerStatsForAllPeriods(data, nickname) {
  const splits = ['nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits']
  const checkpoints = splits
  const segments = ['overworld', 'nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra']
  const periods = [
    { key: 'avg1d', days: 1 },
    { key: 'avg7d', days: 7 },
    { key: 'avg30d', days: 30 },
    { key: 'avgAT', days: 9999 }
  ]
  const requestedPlayer = nickname.trim().toLowerCase()
  const cutoffs = periods.map(({ days }) =>
    new Date(Date.now() - 24 * 60 * 60 * 1000 * days).toISOString()
  )
  const periodStats = periods.map(() => ({}))
  const segmentTimes = Object.fromEntries(segments.map(segment => [
    segment,
    Object.fromEntries(periods.map(({ key }) => [key, []]))
  ]))

  for (const run of data) {
    if (!hasReachedNetherOrEnd(run)) continue
    const runNickname = run.nickname.toLowerCase()
    const isTargetForDistribution = typeof run.nickname === 'string' &&
      run.nickname.trim().toLowerCase() === requestedPlayer
    const includedPeriodIndexes = []
    cutoffs.forEach((cutoff, index) => {
      if (run.insertTime >= cutoff) includedPeriodIndexes.push(index)
    })
    if (!includedPeriodIndexes.length) continue

    const checkpointTimes = checkpoints.map(checkpoint => run[checkpoint])
    const runSegmentTimes = segments.map((_, index) => {
      const end = checkpointTimes[index]
      const start = index === 0 ? 0 : checkpointTimes[index - 1]
      return Number.isFinite(end) && Number.isFinite(start) && end > start
        ? end - start
        : undefined
    })

    includedPeriodIndexes.forEach(periodIndex => {
      const period = periods[periodIndex]

      let stats = periodStats[periodIndex][runNickname]
      if (!stats) {
        stats = {
          checkpoints: Object.fromEntries(checkpoints.map(checkpoint => [
            checkpoint,
            { sum: 0, counter: 0 }
          ])),
          segments: Object.fromEntries(segments.map(segment => [
            segment,
            { counter: 0, sum: 0, fastest: Infinity }
          ]))
        }
        periodStats[periodIndex][runNickname] = stats
      }

      checkpoints.forEach((split, checkpointIndex) => {
        const time = checkpointTimes[checkpointIndex]
        if (time) {
          stats.checkpoints[split].sum += time
          stats.checkpoints[split].counter++
        }
      })

      segments.forEach((segment, segmentIndex) => {
        const segmentTime = runSegmentTimes[segmentIndex]
        if (segmentTime === undefined) return
        const segmentStats = stats.segments[segment]
        segmentStats.counter++
        segmentStats.sum += segmentTime
        segmentStats.fastest = Math.min(segmentStats.fastest, segmentTime)
        if (isTargetForDistribution) {
          segmentTimes[segment][period.key].push(segmentTime)
        }
      })
    })
  }

  const splitData = Object.fromEntries(splits.map(split => [
    split,
    Object.fromEntries(periods.map(({ key }, periodIndex) => {
      const checkpointStats = periodStats[periodIndex][requestedPlayer]?.checkpoints[split]
      const { sum = 0, counter = 0 } = checkpointStats ?? {}
      return [key, counter > 0 ? sum / counter : undefined]
    }))
  ]))

  periodStats.forEach((playerStats, periodIndex) => {
    for (const stats of Object.values(playerStats)) {
      segments.forEach(segment => {
        const segmentStats = stats.segments[segment]
        segmentStats.avg = segmentStats.counter > 0
          ? segmentStats.sum / segmentStats.counter
          : undefined
      })
    }
  })

  const segmentStatsByPeriod = Object.fromEntries(segments.map(segment => [segment, {}]))
  periods.forEach(({ key }, periodIndex) => {
    const playerStats = periodStats[periodIndex][requestedPlayer]
    segments.forEach(segment => {
      const stats = playerStats?.segments[segment]
      if (!stats) {
        segmentStatsByPeriod[segment][key] = { counter: 0 }
        return
      }

      const { sum, ...publicStats } = stats
      segmentStatsByPeriod[segment][key] = {
        ...publicStats,
        fastest: Number.isFinite(stats.fastest) ? stats.fastest : undefined
      }
    })
  })

  return { splitData, segmentStats: segmentStatsByPeriod, segmentTimes }
}

export async function getPlayerDataForAllPeriod(data, nickname) {
  return getPlayerStatsForAllPeriods(data, nickname).splitData
}

export function getPlayerSplitStatsForAllPeriods(data, nickname) {
  return getPlayerStatsForAllPeriods(data, nickname).segmentStats
}

export function getPlayerSegmentTimesForAllPeriods(data, nickname) {
  return getPlayerStatsForAllPeriods(data, nickname).segmentTimes
}

/* Build each average data array for one specifid time period */
export async function getAllDataByPlayerAndDay(data, player, day) {
  const trimData = await sanitizeData(data, day)
  player = player.trim().toLowerCase()

  /* Building the player's data array  */
  let playersData = []
  playersData[player] = []
  trimData.forEach(run => {
    const nickname = run.nickname.toLowerCase()
    // If it's a new player we create the cell, if not we insert into the corresponding username
    if (nickname == player) {
      playersData[nickname].push(run)
    }
  })

  /* Building the player's split array */
  const splits = ['nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits']

  let playersSplit = {}
  for (const player in playersData) {
    // Initializing each player into the final array
    playersSplit[player] = []

    // Initializing each split for this player
    splits.forEach(split => {
      playersSplit[player][split] = { run: [] }
    })

    const runs = playersData[player]
    // Pathing into each run of each player
    runs.forEach(run => {
      // Pathing all splits
      splits.forEach(split => {
        // Only adding the split if it was played
        if (run[split]) {
          playersSplit[player][split]["run"].push(run[split])
        }
      })
    })

    // Pathing threw each split to get additional datas like number of each split played and fastest and avg time of the said split
    splits.forEach(split => {
      const values = playersSplit[player][split].run
      if (values.length > 0) {
        const fastest = Math.min(...values)
        const sum = values.reduce((a, b) => a + b, 0)
        const avg = sum / values.length

        playersSplit[player][split].fastest = fastest
        playersSplit[player][split].avg = avg
        playersSplit[player][split].counter = values.length
      }
    })
  }
  return [playersSplit]
}


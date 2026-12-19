function normalizeRunnerName(name) {
  return typeof name === 'string' ? name.trim().toLowerCase() : ''
}

function parseCsvRecords(csv) {
  if (typeof csv !== 'string') throw new Error('Invalid runner identity sheet CSV')

  const text = csv.replace(/^\uFEFF/, '')
  const records = []
  let record = []
  let field = ''
  let quoted = false

  for (let index = 0; index < text.length; index++) {
    const character = text[index]
    if (quoted) {
      if (character === '"') {
        if (text[index + 1] === '"') {
          field += '"'
          index++
        } else {
          quoted = false
        }
      } else {
        field += character
      }
    } else if (character === '"' && field.length === 0) {
      quoted = true
    } else if (character === ',') {
      record.push(field)
      field = ''
    } else if (character === '\r' || character === '\n') {
      record.push(field)
      records.push(record)
      record = []
      field = ''
      if (character === '\r' && text[index + 1] === '\n') index++
    } else {
      field += character
    }
  }

  if (quoted) throw new Error('Unterminated quoted field in runner identity sheet CSV')
  if (field.length > 0 || record.length > 0) {
    record.push(field)
    records.push(record)
  }
  return records
}

export function parseRunnerIdentitySheetEntries(csv) {
  const [header, ...rows] = parseCsvRecords(csv)
  if (!header || header[2]?.trim().toLowerCase() !== 'uuid') {
    throw new Error('Runner identity sheet must have a UUID column in column C')
  }

  const mappings = new Map()
  const entries = []
  for (const row of rows) {
    const nickname = row[0]?.trim()
    if (!nickname) continue

    const uuid = row[2]?.trim()
    if (!/^(?:[0-9a-f]{32}|[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12})$/i.test(uuid || '')) {
      throw new Error(`Invalid UUID for runner "${nickname}" in identity sheet`)
    }

    const normalizedUuid = uuid.toLowerCase()
    const preferredNickname = row[1]?.trim() || nickname
    for (const alias of [nickname, row[1]?.trim()].filter(Boolean)) {
      const key = normalizeRunnerName(alias)
      const existingUuid = mappings.get(key)
      if (existingUuid && existingUuid !== normalizedUuid) {
        throw new Error(`Conflicting UUID mappings for runner "${alias}" in identity sheet`)
      }
      mappings.set(key, normalizedUuid)
      entries.push({
        nickname: alias,
        uuid: normalizedUuid,
        canonicalNickname: preferredNickname
      })
    }
  }

  return entries
}

export function parseRunnerIdentitySheet(csv) {
  return new Map(parseRunnerIdentitySheetEntries(csv).map(({ nickname, uuid }) => [
    normalizeRunnerName(nickname),
    uuid
  ]))
}

export function parseLeaderboardSheetRunnerNames(csv, thunderlessOnly = false) {
  const records = parseCsvRecords(csv)
  const normalizeHeader = value => value.replace(/^\uFEFF/, '').trim().toLowerCase()
  const headerIndex = records.findIndex(row => {
    const headers = row.map(normalizeHeader)
    return headers.includes('#') &&
      headers.includes('runner') &&
      headers.includes('igt') &&
      (!thunderlessOnly || headers.includes('thunder?'))
  })
  if (headerIndex < 0) {
    throw new Error('Invalid leaderboard sheet columns')
  }

  const headers = records[headerIndex].map(normalizeHeader)
  const rankIndex = headers.indexOf('#')
  const runnerIndex = headers.indexOf('runner')
  const igtIndex = headers.indexOf('igt')
  const thunderIndex = headers.indexOf('thunder?')
  const names = []

  for (const row of records.slice(headerIndex + 1)) {
    const nickname = row[runnerIndex]?.trim()
    if (!nickname) continue
    if (thunderlessOnly && normalizeRunnerName(row[thunderIndex]) !== 'less') continue
    if (!/^\d+$/.test(row[rankIndex]?.trim() ?? '') || !row[igtIndex]?.trim()) {
      throw new Error(`Invalid leaderboard entry for runner "${nickname}"`)
    }
    names.push(nickname)
  }
  return names
}

export function collectRunnerCandidates(aaData, leaderboardNames, sheetEntries = []) {
  const candidates = new Map()
  const addCandidate = (nickname, source) => {
    if (typeof nickname !== 'string' || !nickname.trim()) return
    const key = normalizeRunnerName(nickname)
    let candidate = candidates.get(key)
    if (!candidate) {
      candidate = { nickname: nickname.trim(), sources: new Set() }
      candidates.set(key, candidate)
    }
    candidate.sources.add(source)
  }

  for (const run of aaData) addCandidate(run?.nickname, 'aa')
  for (const nickname of leaderboardNames) addCandidate(nickname, 'leaderboard')
  for (const { nickname } of sheetEntries) addCandidate(nickname, 'sheet')
  return [...candidates.values()]
}

export async function resolveRunnerIdentity(nickname, sheetMappings, resolveProfile) {
  const mapping = sheetMappings.get(normalizeRunnerName(nickname))
  if (mapping) {
    if (typeof mapping === 'string') return { uuid: mapping, nickname }
    return { uuid: mapping.uuid, nickname: mapping.canonicalNickname }
  }
  return resolveProfile(nickname)
}

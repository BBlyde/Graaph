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
    for (const alias of [nickname, row[1]?.trim()].filter(Boolean)) {
      const key = normalizeRunnerName(alias)
      const existingUuid = mappings.get(key)
      if (existingUuid && existingUuid !== normalizedUuid) {
        throw new Error(`Conflicting UUID mappings for runner "${alias}" in identity sheet`)
      }
      mappings.set(key, normalizedUuid)
      entries.push({ nickname: alias, uuid: normalizedUuid })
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

export function collectRunnerCandidates(aaData, totorewaNames, sheetEntries = []) {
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
  for (const nickname of totorewaNames) addCandidate(nickname, 'totorewa')
  for (const { nickname } of sheetEntries) addCandidate(nickname, 'sheet')
  return [...candidates.values()]
}

export async function resolveRunnerIdentity(nickname, sheetMappings, resolveProfile) {
  const uuid = sheetMappings.get(normalizeRunnerName(nickname))
  if (uuid) return { uuid, nickname }
  return resolveProfile(nickname)
}

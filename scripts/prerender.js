import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'

import { prerenderPages } from '../src/seoPages.js'
import {
  fetchGlobalCompletionsPage,
  fetchGlobalStatsSnapshot,
  getAllLeaderboardData,
  getGlobalStatsLeaderboards,
  getRunnerHeadUrl
} from '../src/services/playerService.js'

const projectRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const distDirectory = path.join(projectRoot, 'dist')
const template = await readFile(path.join(distDirectory, 'index.html'), 'utf8')
const apiOrigin = 'https://api.graaph.run'
const nativeFetch = globalThis.fetch

globalThis.fetch = (input, init) => {
  const request = typeof input === 'string' && input.startsWith('/')
    ? new URL(input, apiOrigin)
    : input
  const options = { ...init }
  if (!options.signal) options.signal = AbortSignal.timeout(30_000)
  return nativeFetch(request, options)
}

function escapeHtml(value) {
  return value
    .replaceAll('&', '&amp;')
    .replaceAll('"', '&quot;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
}

function updateMeta(html, attribute, value, content) {
  const tagPattern = new RegExp(`<meta(?=[^>]*\\b${attribute}="${value}")[^>]*>`)
  const match = html.match(tagPattern)
  if (!match) throw new Error(`Missing meta tag: ${attribute}="${value}"`)
  return html.replace(tagPattern, tag => tag.replace(/\bcontent="[^"]*"/, `content="${escapeHtml(content)}"`))
}

function renderPage(templateHtml, route, page) {
  const canonicalUrl = new URL(page.canonicalPath || route, 'https://graaph.run').href
  let html = templateHtml.replace(/<title>[\s\S]*?<\/title>/, `<title>${escapeHtml(page.title)}</title>`)
  html = updateMeta(html, 'name', 'description', page.description)
  html = updateMeta(html, 'property', 'og:title', page.title)
  html = updateMeta(html, 'property', 'og:description', page.description)
  html = updateMeta(html, 'property', 'og:url', canonicalUrl)
  html = updateMeta(html, 'name', 'twitter:title', page.title)
  html = updateMeta(html, 'name', 'twitter:description', page.description)

  const canonicalPattern = /<link\s+rel="canonical"\s+href="[^"]*">/
  if (!canonicalPattern.test(html)) throw new Error('Missing canonical link')
  html = html.replace(canonicalPattern, `<link rel="canonical" href="${escapeHtml(canonicalUrl)}">`)
  if (page.faviconUrl) {
    const faviconPattern = /<link\s+rel="icon"[^>]*>/
    if (!faviconPattern.test(html)) throw new Error('Missing favicon link')
    html = html.replace(faviconPattern, tag =>
      tag.replace(/\bhref="[^"]*"/, `href="${escapeHtml(page.faviconUrl)}"`)
    )
  }

  const links = page.links
    .map(([href, label]) => `<li><a href="${escapeHtml(href)}">${escapeHtml(label)}</a></li>`)
    .join('')
  const content = [
    '<main>',
    `<h1>${escapeHtml(page.heading)}</h1>`,
    `<p>${escapeHtml(page.intro)}</p>`,
    `<nav aria-label="Explore Graaph"><ul>${links}</ul></nav>`,
    '</main>'
  ].join('')

  if (!html.includes('<div id="app"></div>')) throw new Error('Missing Vue app mount point')
  return html.replace('<div id="app"></div>', `<div id="app">${content}</div>`)
}

function formatRunTime(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function formatStatTime(milliseconds) {
  const tenths = Math.floor(milliseconds / 100)
  const totalSeconds = Math.floor(tenths / 10)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = String(totalSeconds % 60).padStart(2, '0')
  const tenth = tenths % 10
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${seconds}.${tenth}`
  return `${minutes}:${seconds}.${tenth}`
}

function formatOptionalStatTime(milliseconds) {
  return Number.isFinite(milliseconds) && milliseconds > 0
    ? formatStatTime(milliseconds)
    : 'not available'
}

function renderPlayerLink(nickname) {
  const href = `/player/${encodeURIComponent(nickname)}`
  return `<a href="${escapeHtml(href)}">${escapeHtml(nickname)}</a>`
}

function renderCompletionList(runs, limit) {
  return runs.slice(0, limit).map(run => {
    const date = new Date(run.insertTime)
    const formattedDate = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(date)
    return `<li>${renderPlayerLink(run.nickname)} — <time datetime="${escapeHtml(run.insertTime)}">${escapeHtml(formattedDate)}</time> — ${formatRunTime(run.finish)}</li>`
  }).join('')
}

function renderSnapshotSection(route, snapshots) {
  if (route === '/' || route === '/completions') {
    const limit = route === '/' ? 3 : 10
    const heading = route === '/' ? 'Recent All Advancements completions' : 'Latest All Advancements completions'
    return `<section><h2>${heading}</h2><ol>${renderCompletionList(snapshots.completions.runs, limit)}</ol></section>`
  }

  if (route === '/leaderboard') {
    const entries = snapshots.leaderboard.slice(0, 10).map(run =>
      `<li value="${run.place}">${renderPlayerLink(run.players[0])} — ${escapeHtml(run.completionTime)}</li>`
    ).join('')
    return `<section><h2>Top Minecraft All Advancements solo runs</h2><ol>${entries}</ol></section>`
  }

  if (route === '/stats') {
    const cards = ['finish-average', 'finish-fastest', 'nether-count']
      .map(key => snapshots.stats.cards.find(card => card.key === key))
    if (cards.some(card => !card || card.entries.length === 0)) {
      throw new Error('Global statistics snapshot is missing SEO leaderboard entries')
    }

    const sections = cards.map(card => {
      const entries = card.entries.slice(0, 5).map(entry => {
        const value = card.metric === 'count'
          ? new Intl.NumberFormat('en').format(entry.value)
          : formatStatTime(entry.value)
        const sample = Number.isFinite(entry.sampleSize)
          ? ` (${new Intl.NumberFormat('en').format(entry.sampleSize)} runs)`
          : ''
        return `<li>${renderPlayerLink(entry.nickname)} — ${value}${sample}</li>`
      }).join('')
      return `<section><h2>${escapeHtml(card.title)}</h2><ol>${entries}</ol></section>`
    }).join('')

    const updatedAt = snapshots.stats.updatedAt
    const formattedDate = new Intl.DateTimeFormat('en-GB', {
      day: 'numeric',
      month: 'long',
      year: 'numeric',
      timeZone: 'UTC'
    }).format(new Date(updatedAt))
    return `<section><p>Statistics snapshot updated <time datetime="${escapeHtml(updatedAt)}">${escapeHtml(formattedDate)}</time>.</p>${sections}</section>`
  }

  return ''
}

function renderProfileSection(profile) {
  const { nickname, leaderboardEntry, stats, recentRuns } = profile
  const splitLabels = [
    ['nether', 'Nether'],
    ['bastion', 'Bastion'],
    ['fortress', 'Fortress'],
    ['stronghold', 'Stronghold'],
    ['end', 'End'],
    ['elytra', 'Elytra'],
    ['credits', 'Credits']
  ]
  const splitRows = splitLabels
    .map(([key, label]) => ({ key, label, stats: stats.splits[key] }))
    .filter(({ stats: split }) => split.counter > 0)
    .map(({ label, stats: split }) =>
      `<tr><th scope="row">${label}</th><td>${new Intl.NumberFormat('en').format(split.counter)}</td><td>${formatOptionalStatTime(split.avg)}</td><td>${formatOptionalStatTime(split.fastest)}</td></tr>`
    ).join('')
  const recentRunsSection = recentRuns.length
    ? `<section><h3>Recent All Advancements completions</h3><ol>${renderCompletionList(recentRuns, 3)}</ol></section>`
    : ''
  const completionStats = stats.completions
  const completionSummary = completionStats.counter > 0
    ? `<p>All-time completions: ${new Intl.NumberFormat('en').format(completionStats.counter)}; average completion: ${formatOptionalStatTime(completionStats.avg)}; fastest recorded completion: ${formatOptionalStatTime(completionStats.fastest)}.</p>`
    : '<p>No completed runs are recorded in the all-time statistics snapshot.</p>'
  const leaderboardSummary = `<p>Solo leaderboard: #${leaderboardEntry.place} with a time of ${escapeHtml(leaderboardEntry.completionTime)} (recorded ${escapeHtml(leaderboardEntry.date)}).</p>`
  const splitTable = splitRows
    ? `<table><thead><tr><th scope="col">Split</th><th scope="col">Runs</th><th scope="col">Average</th><th scope="col">Fastest</th></tr></thead><tbody>${splitRows}</tbody></table>`
    : '<p>No split statistics are available in the all-time snapshot.</p>'

  return [
    '<section>',
    `<h2>${escapeHtml(nickname)} all-time Minecraft AA stats</h2>`,
    leaderboardSummary,
    completionSummary,
    '<h3>Split statistics</h3>',
    splitTable,
    recentRunsSection,
    '</section>'
  ].join('')
}

function createProfileSeoPage(profile) {
  const { nickname, leaderboardEntry } = profile
  const profilePath = `/player/${encodeURIComponent(nickname)}`
  return {
    title: `${nickname} Stats | Graaph`,
    description: `Explore ${nickname}'s Minecraft All Advancements leaderboard position, all-time completion records, and split statistics on Graaph.`,
    heading: `${nickname} Minecraft All Advancements player stats`,
    intro: `${nickname} is ranked #${leaderboardEntry.place} on the solo All Advancements leaderboard. Explore their all-time completion and split statistics.`,
    canonicalPath: profilePath,
    faviconUrl: getRunnerHeadUrl(nickname),
    links: [
      ['/leaderboard', 'Minecraft All Advancements leaderboard'],
      ['/completions', 'Recent All Advancements completions'],
      ['/versus', 'Compare Minecraft AA players']
    ]
  }
}

function buildProfilePages(leaderboard, statsSnapshot, completions) {
  const statsByName = new Map(statsSnapshot.players.map(player => [
    player.nickname.toLowerCase(),
    player
  ]))
  const seenNames = new Set()
  const profiles = []

  for (const leaderboardEntry of leaderboard.slice(0, 10)) {
    const nickname = leaderboardEntry.players[0]
    if (!/^[A-Za-z0-9_]{1,16}$/.test(nickname)) {
      console.warn(`[prerender] Skipping profile with invalid Minecraft name: ${nickname}`)
      continue
    }

    const normalizedName = nickname.toLowerCase()
    if (seenNames.has(normalizedName)) continue
    seenNames.add(normalizedName)

    const stats = statsByName.get(normalizedName)
    if (!stats || stats.completions.counter <= 0) {
      console.warn(`[prerender] Skipping profile without all-time completion stats: ${nickname}`)
      continue
    }

    profiles.push({
      nickname,
      leaderboardEntry,
      stats,
      recentRuns: completions.runs.filter(run =>
        run.nickname.toLowerCase() === normalizedName
      )
    })
  }

  if (profiles.length === 0) {
    throw new Error('No eligible player profiles were found for SEO prerendering')
  }
  return profiles
}

async function loadSnapshots() {
  const [completions, statsSnapshot, leaderboard] = await Promise.all([
    fetchGlobalCompletionsPage(),
    fetchGlobalStatsSnapshot(9999),
    getAllLeaderboardData('aa')
  ])
  if (completions.runs.length === 0 || leaderboard.length === 0) {
    throw new Error('SEO prerender data source returned no public entries')
  }
  return {
    completions,
    statsSnapshot,
    stats: {
      updatedAt: statsSnapshot.updatedAt,
      cards: getGlobalStatsLeaderboards(statsSnapshot.players)
    },
    leaderboard,
    profiles: buildProfilePages(leaderboard, statsSnapshot, completions)
  }
}

let snapshots
try {
  snapshots = await loadSnapshots()
} catch (error) {
  throw new Error('Unable to load public data required for SEO prerendering', { cause: error })
} finally {
  globalThis.fetch = nativeFetch
}

for (const { path: route, page } of prerenderPages) {
  const routeDirectory = path.join(distDirectory, route.replace(/^\/|\/$/g, ''))
  const outputDirectory = route === '/' ? distDirectory : routeDirectory
  await mkdir(outputDirectory, { recursive: true })
  const html = renderPage(template, route, page)
  const snapshotSection = renderSnapshotSection(route, snapshots)
  const renderedHtml = snapshotSection
    ? html.replace('</main>', `${snapshotSection}</main>`)
    : html
  await writeFile(path.join(outputDirectory, 'index.html'), renderedHtml)
  console.info(`[prerender] ${route}`)
}

for (const profile of snapshots.profiles) {
  const page = createProfileSeoPage(profile)
  const route = page.canonicalPath
  const outputDirectory = path.join(distDirectory, 'player', profile.nickname)
  await mkdir(outputDirectory, { recursive: true })
  const html = renderPage(template, route, page)
  const renderedHtml = html.replace('</main>', `${renderProfileSection(profile)}</main>`)
  await writeFile(path.join(outputDirectory, 'index.html'), renderedHtml)
  console.info(`[prerender] ${route}`)
}

const sitemapPath = path.join(distDirectory, 'sitemap.xml')
let sitemap = await readFile(sitemapPath, 'utf8')
if (!sitemap.includes('</urlset>')) throw new Error('Invalid sitemap: missing urlset closing tag')
const lastModified = snapshots.stats.updatedAt.slice(0, 10)
const profileUrls = snapshots.profiles.map(profile => {
  const url = new URL(`/player/${encodeURIComponent(profile.nickname)}`, 'https://graaph.run').href
  return `  <url>\n    <loc>${escapeHtml(url)}</loc>\n    <lastmod>${lastModified}</lastmod>\n  </url>`
}).join('\n')
sitemap = sitemap.replace('</urlset>', `${profileUrls}\n</urlset>`)
await writeFile(sitemapPath, sitemap)

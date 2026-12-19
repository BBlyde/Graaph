<template>
  <section class="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
    <div class="space-y-6">
      <div class="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <PlayerDetails :advancedData="advancedData" :backTo="backTo" :backLabel="backLabel" />
        <div v-if="!loading && !error" class="flex items-center gap-3">
          <div class="relative">
            <select id="stats-period" v-model="selectedDays"
              class="h-10 appearance-none border border-white/15 bg-[#151517] px-3 pr-9 text-sm text-white outline-none transition hover:border-primarry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
              @change="changeDay(Number($event.target.value))">
              <option :value="1">24 Hours</option>
              <option :value="7">7 Days</option>
              <option :value="30">30 Days</option>
              <option :value="9999">All time</option>
            </select>
            <svg class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
              xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"
              aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6" />
            </svg>
          </div>
        </div>
      </div>

      <div v-if="loading" class="border border-primarry bg-[#151517] px-5 py-4 text-sm text-zinc-300" role="status">
        LOADING GRAAPHS..
      </div>
      <div v-else-if="error" class="border border-red-500 bg-[#151517] px-5 py-4 text-sm text-red-200" role="alert">
        {{ error }}
      </div>
      <div v-else class="grid min-w-0 gap-4 lg:grid-cols-2">
        <div v-if="pacemanHistoryError" class="border border-red-500 bg-[#151517] px-4 py-3 text-sm text-red-200 lg:col-span-2" role="alert">
          {{ pacemanHistoryError }}
        </div>
        <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4 lg:col-span-2">
          <div class="mb-4 flex items-center justify-between gap-3 border-b border-white/10 pb-3">
            <h2 class="text-sm font-semibold text-zinc-100">RECENT PACES</h2>
            <router-link
              :to="{ name: 'PlayerRuns', params: { id: route.params.id } }"
              class="shrink-0 border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-primarry hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
            >
              ALL RUNS
            </router-link>
          </div>
          <PlayerRecentPaces :runs="recentEndRuns" />
        </article>
        <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
          <div class="mb-4 border-b border-white/10 pb-3">
            <h2 class="text-sm font-semibold uppercase text-zinc-100">SPLIT COUNTERS <span class="text-zinc-400">- {{ selectedPeriodName }}</span></h2>
            <p class="mt-1 text-xs text-zinc-500">
              Number of runs per split
            </p>
          </div>
          <BarChartSplitStats :key="selectedDays" :advancedData="advancedData" />
        </article>

        <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
          <div class="mb-4 border-b border-white/10 pb-3">
            <h2 class="text-sm font-semibold uppercase text-zinc-100">SPLIT TIMINGS <span class="text-zinc-400">- {{ selectedPeriodName }}</span></h2>
            <p class="mt-1 text-xs text-zinc-500">Average/Fastest split times</p>
          </div>
          <BarChartAvgFastestSplit :key="selectedDays" :advancedData="advancedData" />
        </article>

        <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
          <div class="mb-4 border-b border-white/10 pb-3">
            <h2 class="text-sm font-semibold uppercase text-zinc-100">SPLIT RANKINGS <span class="text-zinc-400">- {{ selectedPeriodName }}</span></h2>
            <p class="mt-1 text-xs text-zinc-500">Average/Fastest split rankings</p>
          </div>
          <SplitRankingCharts :key="selectedDays" :advancedData="advancedData" expanded />
        </article>

        <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
          <div class="mb-4 border-b border-white/10 pb-3">
            <h2 class="text-sm font-semibold text-zinc-100">SPLIT HEATMAP</h2>
            <p class="mt-1 text-xs text-zinc-500">Average split times across all periods</p>
          </div>
          <SplitPeriodHeatmap :checkpoint-data="checkpointData" />
        </article>

        <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
          <div class="mb-4 border-b border-white/10 pb-3">
            <div class="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
              <h2 class="self-start text-sm font-semibold text-zinc-100">
                {{ selectedSplitMetric === 'fastest' ? 'FASTEST INDIVIDUAL SPLIT' : 'INDIVIDUAL SPLIT AVERAGES' }}
              </h2>
              <div class="inline-flex shrink-0 border border-white/10 p-0.5" role="group" aria-label="Split statistic">
                <button
                  v-for="metric in splitAverageMetrics"
                  :key="metric.value"
                  type="button"
                  class="px-3 py-1.5 text-xs font-medium transition"
                  :class="selectedSplitMetric === metric.value ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white'"
                  :aria-pressed="selectedSplitMetric === metric.value"
                  @click="selectedSplitMetric = metric.value"
                >
                  {{ metric.label }}
                </button>
              </div>
            </div>
            <p class="mt-1 text-xs text-zinc-500 sm:-mt-2">
              {{ selectedSplitMetric === 'fastest' ? 'Fastest' : 'Average' }} time for each split for every period
            </p>
          </div>
          <BarChartAvgSplit
            :key="route.params.id"
            :segment-averages="segmentAverages"
            :segment-stats="segmentStats"
            :selected-metric="selectedSplitMetric"
          />
        </article>

        <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
          <div class="mb-4 border-b border-white/10 pb-3">
            <h2 class="text-sm font-semibold uppercase text-zinc-100">INDIVIDUAL SPLIT DISTRIBUTION <span class="text-zinc-400">- {{ selectedPeriodName }}</span></h2>
            <p class="mt-1 text-xs text-zinc-500">Distribution of individual split times</p>
          </div>
          <BoxPlotChartSplitDistribution :key="selectedDays" :segmentTimes="segmentTimes" :selectedDays="selectedDays" />
        </article>

        <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4 lg:col-span-2">
          <div class="mb-4 border-b border-white/10 pb-3">
            <div>
              <h2 class="text-sm font-semibold text-zinc-100">DAILY ENTERS</h2>
            </div>
          </div>
          <NetherContributionHeatmap :runs="netherEntries" />
        </article>

      </div>

      <article v-if="!loading && !error" class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
        <div class="mb-4 border-b border-white/10 pb-3">
          <h2 class="text-sm font-semibold text-zinc-100">PERSONAL BEST HISTORY</h2>
        </div>
        <PlayerProgressionChart :records="progressionRecords" :nickname="route.params.id" :loading="progressionLoading" :error="progressionError" empty-message="" />
      </article>
    </div>

  </section>
</template>

<script setup>
import { computed, ref, onMounted, watch } from 'vue'
import { useRoute } from 'vue-router'
import PlayerDetails from '@/components/PlayerDetails.vue'
import PlayerRecentPaces from '@/components/PlayerRecentPaces.vue'
import { fetchPlayerRunHistory, fetchSharedSplitStats, getPlayerDataByDay, getPlayerCompletionStatsByDay, trimAllDataByPlayerId, getDataLeaderboardByPlayer, getMinecraftProfileName, getPlayerStatsForAllPeriods } from '@/services/playerService.js'
import BarChartSplitStats from '@/components/BarChartSplitStats.vue'
import BarChartAvgFastestSplit from '@/components/BarChartAvgFastestSplit.vue'
import SplitRankingCharts from '@/components/SplitRankingCharts.vue'
import BarChartAvgSplit from '@/components/BarChartAvgSplit.vue'
import SplitPeriodHeatmap from '@/components/SplitPeriodHeatmap.vue'
import NetherContributionHeatmap from '@/components/NetherContributionHeatmap.vue'
import PlayerProgressionChart from '@/components/PlayerProgressionChart.vue'
import BoxPlotChartSplitDistribution from '@/components/BoxPlotChartSplitDistribution.vue'
import { fetchPlayerProgression } from '@/services/playerService.js'
const route = useRoute()
const previousPath = window.history.state?.back
const backTo = previousPath === '/leaderboard'
  ? { name: 'Leaderboard' }
  : { name: 'PlayerHome' }
const backLabel = previousPath === '/leaderboard'
  ? 'Back to leaderboard'
  : 'Back to player search'
const playerSplits = ['nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits']

function getSegmentAverages(segmentStats) {
  return Object.fromEntries(Object.entries(segmentStats).map(([segment, periods]) => [
    segment,
    Object.fromEntries(Object.entries(periods).map(([period, stats]) => [period, stats.avg]))
  ]))
}

function createEmptyPlayerStats(nickname) {
  const periodStats = getPlayerStatsForAllPeriods([], nickname)
  return {
    advancedData: {
      nickname: nickname.trim(),
      data: Object.fromEntries(playerSplits.map(split => [
        split,
        { sum: 0, avg: undefined, fastest: undefined, counter: 0 }
      ])),
      completionCount: 0,
      completionStats: { counter: 0 },
      place: undefined,
      completionTime: undefined,
      lastRun: null
    },
    segmentAverages: getSegmentAverages(periodStats.segmentStats),
    checkpointData: periodStats.splitData,
    segmentStats: periodStats.segmentStats,
    segmentTimes: periodStats.segmentTimes
  }
}

const initialPlayerStats = createEmptyPlayerStats(route.params.id)
const advancedData = ref(initialPlayerStats.advancedData)
const segmentAverages = ref(initialPlayerStats.segmentAverages)
const checkpointData = ref(initialPlayerStats.checkpointData)
const segmentStats = ref(initialPlayerStats.segmentStats)
const segmentTimes = ref(initialPlayerStats.segmentTimes)
const netherEntries = ref([])
const recentEndRuns = ref([])
const progressionRecords = ref([])
const progressionLoading = ref(true)
const progressionError = ref(false)
const pacemanHistoryError = ref('')
const loading = ref(true)
const error = ref('')
const day = ref(9999)
const selectedDays = ref(9999)
const selectedSplitMetric = ref('avg')
const splitAverageMetrics = [
  { value: 'avg', label: 'Average' },
  { value: 'fastest', label: 'Fastest' }
]
const selectedPeriodName = computed(() => {
  const periodLabels = {
    1: '24 hours',
    7: '7 days',
    30: '30 days',
    9999: 'all time'
  }
  return periodLabels[selectedDays.value]
})

let latestRequest = 0
let cachedPlayerData = null
let cachedPlayerId = ''
let cachedSharedRankings = new Map()
const rankingPeriods = [
  { days: 1, key: 'avg1d' },
  { days: 7, key: 'avg7d' },
  { days: 30, key: 'avg30d' },
  { days: 9999, key: 'avgAT' }
]

async function fetchSharedRankingForPeriod(id, days) {
  try {
    return await fetchSharedSplitStats(id, days)
  } catch (rankingError) {
    console.error(`Unable to load shared AA rankings for ${days} days:`, rankingError)
    return null
  }
}

function applySharedPeriodStats(playerPeriodStats, sharedRankings) {
  const checkpointData = Object.fromEntries(
    Object.entries(playerPeriodStats.splitData).map(([split, periods]) => [split, { ...periods }])
  )
  const segmentStats = Object.fromEntries(
    Object.entries(playerPeriodStats.segmentStats).map(([segment, periods]) => [
      segment,
      Object.fromEntries(Object.entries(periods).map(([period, stats]) => [period, { ...stats }]))
    ])
  )

  for (const { days, key } of rankingPeriods) {
    const snapshot = sharedRankings.get(days)
    if (!snapshot) continue
    for (const [split, stats] of Object.entries(snapshot.stats)) {
      if (checkpointData[split]) checkpointData[split][key] = stats.avg
    }
    for (const [segment, stats] of Object.entries(snapshot.segments)) {
      if (segmentStats[segment]) segmentStats[segment][key] = stats
    }
  }
  return { checkpointData, segmentStats }
}

const getPlayerDataForPeriod = (playerData, id, selectedDay, sharedRankings) => {
  const periodData = getPlayerDataByDay(playerData, selectedDay, id)
  const trimmedData = trimAllDataByPlayerId(periodData, id)
  const playerDataTrimmed = trimmedData
  const sharedRanking = sharedRankings.get(selectedDay)

  if (sharedRanking) {
    for (const [split, sharedStats] of Object.entries(sharedRanking.stats)) {
      const splitStats = playerDataTrimmed.data[split]
      if (!splitStats) continue
      Object.assign(splitStats, {
        avg: sharedStats.avg,
        counter: sharedStats.counter,
        fastest: sharedStats.fastest,
        lbAvg: sharedStats.lbAvg,
        lbCounter: sharedStats.lbCounter,
        lbFastest: sharedStats.lbFastest,
        lbConversion: sharedStats.lbConversion,
        conversion: sharedStats.conversion,
        sharedLeaderboard: true
      })
    }
  } else {
    for (const splitStats of Object.values(playerDataTrimmed.data)) {
      splitStats.lbAvg = undefined
      splitStats.lbCounter = undefined
      splitStats.lbFastest = undefined
      splitStats.lbConversion = undefined
      splitStats.sharedLeaderboard = false
    }
  }

  const requestedNickname = id.trim().toLowerCase()
  const playerRuns = playerData.filter(run =>
    typeof run?.nickname === 'string' &&
    run.nickname.trim().toLowerCase() === requestedNickname
  )

  const completionStats = sharedRanking
    ? sharedRanking.completionStats
    : getPlayerCompletionStatsByDay(playerRuns, selectedDay)
  return {
    ...playerDataTrimmed,
    completionCount: completionStats.counter,
    completionStats
  }
}

const fetchPlayer = async (id, day) => {
  const request = ++latestRequest
  const normalizedId = id.trim().toLowerCase()
  cachedPlayerData = null
  cachedPlayerId = ''
  cachedSharedRankings = new Map()
  const emptyStats = createEmptyPlayerStats(id)
  advancedData.value = emptyStats.advancedData
  segmentAverages.value = emptyStats.segmentAverages
  checkpointData.value = emptyStats.checkpointData
  segmentStats.value = emptyStats.segmentStats
  segmentTimes.value = emptyStats.segmentTimes
  netherEntries.value = []
  recentEndRuns.value = []
  progressionRecords.value = []
  progressionLoading.value = true
  progressionError.value = false
  pacemanHistoryError.value = ''
  error.value = ''
  loading.value = true

  try {
    const playerRunsRequest = fetchPlayerRunHistory(id).then(
      runs => ({ runs }),
      error => ({ error })
    )
    const profileRequest = getMinecraftProfileName(id).then(
      name => ({ name }),
      error => ({ error })
    )
    const progressionRequest = fetchPlayerProgression(id).then(
      records => ({ records }),
      error => ({ error })
    )
    const leaderboardRequest = getDataLeaderboardByPlayer(id).then(
        leaderboard => ({ leaderboard }),
        error => ({ error })
      )
    const rankingRequests = rankingPeriods.map(async ({ days }) => ({
      days,
      snapshot: await fetchSharedRankingForPeriod(id, days)
    }))
    const [playerRunsResult, profileResult, progressionResult, leaderboardResult, rankingResults] = await Promise.all([
      playerRunsRequest,
      profileRequest,
      progressionRequest,
      leaderboardRequest,
      Promise.all(rankingRequests)
    ])
    if (request !== latestRequest) return
    cachedSharedRankings = new Map(
      rankingResults.map(({ days, snapshot }) => [days, snapshot])
    )

    let playerRuns = []
    if ('error' in playerRunsResult) {
      console.error('Unable to load Paceman player history:', playerRunsResult.error)
      pacemanHistoryError.value = 'Unable to load Paceman datas.'
    } else {
      playerRuns = playerRunsResult.runs
    }
    const lastRun = playerRuns.reduce((latest, run) =>
      !latest || run.insertTime > latest ? run.insertTime : latest, null)
    netherEntries.value = playerRuns.filter(run =>
      Number.isFinite(run?.nether) && run.nether > 0
    )
    recentEndRuns.value = playerRuns
      .filter(run =>
        Number.isFinite(run?.end) &&
        run.end > 0 &&
        Number.isFinite(Date.parse(run?.insertTime))
      )
      .sort((a, b) => Date.parse(b.insertTime) - Date.parse(a.insertTime))

    if ('error' in progressionResult) {
      console.error('Unable to load player progression:', progressionResult.error)
      progressionError.value = true
    } else {
      progressionRecords.value = progressionResult.records
    }
    progressionLoading.value = false

    const playerDataTrimmed = getPlayerDataForPeriod(playerRuns, id, day, cachedSharedRankings)
    const playerPeriodStats = getPlayerStatsForAllPeriods(playerRuns, id)
    const sharedPeriodStats = applySharedPeriodStats(playerPeriodStats, cachedSharedRankings)
    let displayName = id.trim()
    if ('error' in profileResult) {
      console.error('Unable to load Minecraft profile:', profileResult.error)
    } else {
      displayName = profileResult.name
    }

    const nextAdvancedData = {
      ...playerDataTrimmed,
      nickname: displayName,
      lastRun
    }
    segmentAverages.value = getSegmentAverages(sharedPeriodStats.segmentStats)
    checkpointData.value = sharedPeriodStats.checkpointData
    segmentStats.value = sharedPeriodStats.segmentStats
    segmentTimes.value = playerPeriodStats.segmentTimes

    if ('error' in leaderboardResult) {
      console.error('Unable to load leaderboard:', leaderboardResult.error)
    } else {
      nextAdvancedData.place = leaderboardResult.leaderboard?.place
      nextAdvancedData.completionTime = leaderboardResult.leaderboard?.completionTime
    }

    if (request === latestRequest) {
      advancedData.value = nextAdvancedData
      cachedPlayerData = playerRuns
      cachedPlayerId = normalizedId
    }
  } catch (e) {
    console.error('Unable to load player statistics:', e)
    if (request === latestRequest) error.value = 'Unable to load player statistics.'
  } finally {
    if (request === latestRequest) {
      loading.value = false
      progressionLoading.value = false
    }
  }
}

async function changeDay(newDay) {
  const selectedDay = Number(newDay)
  if (!rankingPeriods.some(period => period.days === selectedDay)) {
    console.error('Ignoring unsupported Player Page period:', newDay)
    return
  }
  if (selectedDay === day.value) return
  day.value = selectedDay

  const id = route.params.id
  if (cachedPlayerData !== null && cachedPlayerId === id.trim().toLowerCase()) {
    const playerDataTrimmed = getPlayerDataForPeriod(
      cachedPlayerData,
      id,
      selectedDay,
      cachedSharedRankings
    )
    advancedData.value = {
      ...advancedData.value,
      data: playerDataTrimmed.data,
      completionCount: playerDataTrimmed.completionCount,
      completionStats: playerDataTrimmed.completionStats
    }
    return
  }

  fetchPlayer(id, day.value)
}

onMounted(() => {
  fetchPlayer(route.params.id, day.value)
})

watch(() => route.params.id, (newId) => {
  fetchPlayer(newId, day.value)
})
</script>

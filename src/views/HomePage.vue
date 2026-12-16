<template>
    <section class="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
        <header class="mx-auto mb-10 w-full max-w-2xl text-center">
            <img src="@/assets/logo_only.png" alt="Graaph" class="mx-auto mb-7 h-20 w-auto sm:h-24" />
            <h1 class="text-center text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                GRAAPH
            </h1>
        </header>

        <div v-if="homepageLoading" class="border border-primarry bg-[#151517] px-5 py-4 text-sm text-zinc-300" role="status">
            LOADING GRAAPH...
        </div>
        <div v-else>
        <div class="grid min-w-0 items-stretch gap-4 lg:grid-cols-2">
            <section
                class="h-full min-w-0 border border-white/10 bg-[#151517] px-4 pb-0 pt-2 sm:px-5 sm:pb-1 sm:pt-3"
                aria-labelledby="recent-completions-title"
            >
                <div class="mb-2 flex h-12 items-center justify-between gap-3 border-b border-white/10 pb-3">
                    <h2 id="recent-completions-title" class="text-sm font-semibold text-zinc-100">
                        LATEST COMPLETIONS
                    </h2>
                    <router-link
                        :to="{ name: 'Completions' }"
                        class="shrink-0 border border-white/15 px-3 py-1.5 text-xs font-medium text-zinc-300 transition hover:border-primarry hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
                    >
                        ALL COMPLETIONS
                    </router-link>
                </div>

                <div v-if="loading" class="border border-primarry px-5 py-4 text-sm text-zinc-300" role="status">
                    LOADING RECENT COMPLETIONS...
                </div>
                <div v-else-if="error" class="border border-red-500 px-5 py-4 text-sm text-red-200" role="alert">
                    {{ error }}
                </div>
                <div v-else-if="completions.length === 0" class="border border-white/10 px-5 py-4 text-sm text-zinc-400" role="status">
                    No global completions found.
                </div>
                <div v-else class="overflow-x-auto">
                    <table class="completion-table w-full min-w-[34rem] border-collapse text-left text-sm">
                        <tbody class="divide-y divide-white/5">
                            <tr
                                v-for="(run, index) in completions"
                                :key="run.id ?? `${run.nickname}-${run.insertTime}-${index}`"
                                class="transition-colors hover:bg-white/[0.03]"
                            >
                                <td class="px-4 py-2">
                                    <router-link
                                        :to="{ name: 'PlayerStats', params: { id: run.nickname } }"
                                        class="inline-flex items-center gap-3 text-zinc-200 transition hover:text-primarry focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
                                    >
                                        <img
                                            :src="getRunnerHeadUrl(run.nickname)"
                                            alt=""
                                            aria-hidden="true"
                                            class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                                        />
                                        <span class="font-medium">{{ run.nickname }}</span>
                                    </router-link>
                                </td>
                                <td class="whitespace-nowrap px-4 py-2 text-zinc-400">
                                    <time :datetime="run.insertTime">{{ formatCompletionDate(run.insertTime) }}</time>
                                </td>
                                <td class="whitespace-nowrap px-4 py-2 text-right tabular-nums text-primarry">
                                    {{ formatCompletionTime(run.finish) }}
                                </td>
                            </tr>
                        </tbody>
                    </table>
                </div>
            </section>

            <section
                class="h-full min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4"
                aria-labelledby="daily-split-counts-title"
            >
                <div class="mb-4 flex items-center justify-between gap-2 border-b border-white/10 pb-3">
                    <h2 id="daily-split-counts-title" class="whitespace-nowrap text-xs font-semibold text-zinc-100 sm:text-sm">
                        GLOBAL SPLIT COUNTERS
                    </h2>
                    <div class="flex items-center gap-3">
                        <div class="relative">
                            <select
                                id="home-split-period"
                                v-model="selectedSplitDays"
                                class="h-8 appearance-none border border-white/15 bg-[#151517] px-2 pr-6 text-[11px] text-white outline-none transition hover:border-primarry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry sm:h-9 sm:px-2.5 sm:pr-8 sm:text-xs"
                                @change="loadSplitPeriod(selectedSplitDays)"
                            >
                                <option :value="1">24 Hours</option>
                                <option :value="7">7 Days</option>
                                <option :value="30">30 Days</option>
                                <option :value="9999">All time</option>
                            </select>
                            <svg
                                aria-hidden="true"
                                class="pointer-events-none absolute right-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-zinc-400"
                                viewBox="0 0 24 24"
                                fill="none"
                            >
                                <path
                                    stroke="currentColor"
                                    stroke-linecap="round"
                                    stroke-linejoin="round"
                                    stroke-width="2"
                                    d="m6 9 6 6 6-6"
                                />
                            </svg>
                        </div>
                    </div>
                </div>

                <div v-if="splitCountsLoading && splitCounts.length === 0" class="border border-primarry px-5 py-4 text-sm text-zinc-300" role="status">
                    LOADING SPLIT COUNTS...
                </div>
                <div v-else-if="splitCountsError && splitCounts.length === 0" class="border border-red-500 px-5 py-4 text-sm text-red-200" role="alert">
                    {{ splitCountsError }}
                </div>
                <div v-else class="space-y-8 pt-3">
                    <div v-if="splitCountsError" class="border border-red-500 px-5 py-4 text-sm text-red-200" role="alert">
                        {{ splitCountsError }}
                    </div>
                    <div
                        v-for="(row, rowIndex) in splitCountRows"
                        :key="rowIndex"
                        class="grid w-full grid-cols-4 gap-x-2"
                    >
                        <dl v-for="split in row" :key="split.key" class="min-w-0 text-center">
                            <dt class="text-[10px] font-medium uppercase tracking-wide text-zinc-400 sm:text-xs">
                                {{ split.label }}
                            </dt>
                            <dd class="mt-1 text-sm tabular-nums text-primarry">
                                {{ formatSplitCount(split.count) }}
                            </dd>
                        </dl>
                    </div>
                </div>
            </section>
        </div>

        <section
            class="mt-4 min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4"
            aria-labelledby="split-leaders-title"
        >
            <div class="mb-4 flex flex-col gap-3 border-b border-white/10 pb-3 sm:flex-row sm:items-center sm:justify-between">
                <h2 id="split-leaders-title" class="text-sm font-semibold text-zinc-100">
                    SPLIT LEADERS - {{ selectedSplitPeriodLabel }}
                </h2>
            </div>

            <div class="space-y-6">
                <section aria-labelledby="top-split-runners-title">
                    <h3 id="top-split-runners-title" class="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-400">
                        Most splits
                    </h3>
                    <div v-if="topSplitRunnersLoading && topSplitRunners.length === 0" class="border border-primarry px-5 py-3 text-sm text-zinc-300" role="status">
                        LOADING MOST SPLITS...
                    </div>
                    <div v-else-if="topSplitRunnersError && topSplitRunners.length === 0" class="border border-red-500 px-5 py-3 text-sm text-red-200" role="alert">
                        {{ topSplitRunnersError }}
                    </div>
                    <div v-else>
                    <div v-if="topSplitRunnersError" class="mb-3 border border-red-500 px-5 py-3 text-sm text-red-200" role="alert">
                        {{ topSplitRunnersError }}
                    </div>
                    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                        <dl
                            v-for="split in topSplitRunners"
                            :key="split.key"
                            class="min-w-0 border border-white/5 bg-white/[0.02] px-2 py-3 text-center"
                        >
                            <dt class="text-[10px] font-medium uppercase tracking-wide text-zinc-400 sm:text-xs">
                                {{ split.label }}
                            </dt>
                            <dd class="mt-2 flex min-w-0 items-center justify-center gap-2 text-sm">
                                <router-link
                                    v-if="split.nickname"
                                    :to="{ name: 'PlayerStats', params: { id: split.nickname } }"
                                    :title="split.nickname"
                                    :aria-label="`${split.nickname}: ${formatSplitCount(split.count)} times`"
                                    class="group relative flex min-w-0 items-center gap-2 transition hover:text-white"
                                >
                                    <img :src="getRunnerHeadUrl(split.nickname)" alt="" aria-hidden="true" class="h-6 w-6 shrink-0 border border-white/10 object-cover" />
                                    <span role="tooltip" class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded border border-white/15 bg-[#101011] px-2 py-1 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{{ split.nickname }}</span>
                                    <span class="tabular-nums text-primarry">{{ formatSplitCount(split.count) }}</span>
                                </router-link>
                                <span v-else class="text-zinc-500">—</span>
                            </dd>
                        </dl>
                    </div>
                    </div>
                </section>

                <section aria-labelledby="best-average-splits-title">
                    <h3 id="best-average-splits-title" class="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-400">
                        Best average
                    </h3>
                    <div v-if="bestAverageSplitsLoading && bestAverageSplits.length === 0" class="border border-primarry px-5 py-3 text-sm text-zinc-300" role="status">
                        LOADING BEST AVERAGE SPLITS...
                    </div>
                    <div v-else-if="bestAverageSplitsError && bestAverageSplits.length === 0" class="border border-red-500 px-5 py-3 text-sm text-red-200" role="alert">
                        {{ bestAverageSplitsError }}
                    </div>
                    <div v-else>
                    <div v-if="bestAverageSplitsError" class="mb-3 border border-red-500 px-5 py-3 text-sm text-red-200" role="alert">
                        {{ bestAverageSplitsError }}
                    </div>
                    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                        <dl
                            v-for="split in bestAverageSplits"
                            :key="split.key"
                            class="min-w-0 border border-white/5 bg-white/[0.02] px-2 py-3 text-center"
                        >
                            <dt class="text-[10px] font-medium uppercase tracking-wide text-zinc-400 sm:text-xs">
                                {{ split.label }}
                            </dt>
                            <dd class="mt-2 flex min-w-0 items-center justify-center gap-2 text-sm">
                                <router-link
                                    v-if="split.nickname"
                                    :to="{ name: 'PlayerStats', params: { id: split.nickname } }"
                                    :title="split.nickname"
                                    :aria-label="`${split.nickname}: ${formatCompletionTime(split.average)}`"
                                    class="group relative flex min-w-0 items-center gap-2 transition hover:text-white"
                                >
                                    <img :src="getRunnerHeadUrl(split.nickname)" alt="" aria-hidden="true" class="h-6 w-6 shrink-0 border border-white/10 object-cover" />
                                    <span role="tooltip" class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded border border-white/15 bg-[#101011] px-2 py-1 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{{ split.nickname }}</span>
                                    <span class="tabular-nums text-primarry">{{ formatCompletionTime(split.average) }}</span>
                                </router-link>
                                <span v-else class="text-zinc-500">—</span>
                            </dd>
                        </dl>
                    </div>
                    </div>
                </section>

                <section aria-labelledby="fastest-splits-title">
                    <h3 id="fastest-splits-title" class="mb-3 text-xs font-medium uppercase tracking-wide text-zinc-400">
                        Fastest
                    </h3>
                    <div v-if="fastestSplitsLoading && fastestSplits.length === 0" class="border border-primarry px-5 py-3 text-sm text-zinc-300" role="status">
                        LOADING FASTEST SPLITS...
                    </div>
                    <div v-else-if="fastestSplitsError && fastestSplits.length === 0" class="border border-red-500 px-5 py-3 text-sm text-red-200" role="alert">
                        {{ fastestSplitsError }}
                    </div>
                    <div v-else>
                    <div v-if="fastestSplitsError" class="mb-3 border border-red-500 px-5 py-3 text-sm text-red-200" role="alert">
                        {{ fastestSplitsError }}
                    </div>
                    <div class="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:grid-cols-8">
                        <dl
                            v-for="split in fastestSplits"
                            :key="split.key"
                            class="min-w-0 border border-white/5 bg-white/[0.02] px-2 py-3 text-center"
                        >
                            <dt class="text-[10px] font-medium uppercase tracking-wide text-zinc-400 sm:text-xs">
                                {{ split.label }}
                            </dt>
                            <dd class="mt-2 flex min-w-0 items-center justify-center gap-2 text-sm">
                                <router-link
                                    v-if="split.nickname"
                                    :to="{ name: 'PlayerStats', params: { id: split.nickname } }"
                                    :title="split.nickname"
                                    :aria-label="`${split.nickname}: ${formatCompletionTime(split.time)}`"
                                    class="group relative flex min-w-0 items-center gap-2 transition hover:text-white"
                                >
                                    <img :src="getRunnerHeadUrl(split.nickname)" alt="" aria-hidden="true" class="h-6 w-6 shrink-0 border border-white/10 object-cover" />
                                    <span role="tooltip" class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded border border-white/15 bg-[#101011] px-2 py-1 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover:opacity-100 group-focus-visible:opacity-100">{{ split.nickname }}</span>
                                    <span class="tabular-nums text-primarry">{{ formatCompletionTime(split.time) }}</span>
                                </router-link>
                                <span v-else class="text-zinc-500">—</span>
                            </dd>
                        </dl>
                    </div>
                    </div>
                </section>
            </div>
        </section>

        <article class="mt-4 min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
            <div class="mb-4 border-b border-white/10 pb-3">
                <h2 class="text-sm font-semibold text-zinc-100">WORLD RECORD HISTORY</h2>
            </div>
            <PlayerProgressionChart
                :records="worldRecordRecords"
                :loading="worldRecordLoading"
                :error="worldRecordError"
                record-label="WR"
                loading-message="Loading world record history..."
                empty-message="No world record history"
            />
        </article>
        </div>
    </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import PlayerProgressionChart from '@/components/PlayerProgressionChart.vue'
import {
    fetchBestGlobalAverageSplits,
    fetchFastestGlobalSplits,
    fetchGlobalSplitCounts,
    fetchRecentGlobalCompletions,
    fetchTopGlobalSplitRunners,
    fetchWorldRecordProgression,
    getRunnerHeadUrl
} from '@/services/playerService.js'

const completions = ref([])
const loading = ref(true)
const error = ref('')
const splitCounts = ref([])
const selectedSplitDays = ref(1)
const splitPeriodLabels = {
    1: '24 HOURS',
    7: '7 DAYS',
    30: '30 DAYS',
    9999: 'ALL TIME'
}
const selectedSplitPeriodLabel = computed(() => splitPeriodLabels[selectedSplitDays.value])
const splitCountRows = computed(() => {
    const rows = []
    for (let index = 0; index < splitCounts.value.length; index += 4) {
        rows.push(splitCounts.value.slice(index, index + 4))
    }
    return rows
})
const splitCountsLoading = ref(true)
const splitCountsError = ref('')
const topSplitRunners = ref([])
const topSplitRunnersLoading = ref(true)
const topSplitRunnersError = ref('')
const bestAverageSplits = ref([])
const bestAverageSplitsLoading = ref(true)
const bestAverageSplitsError = ref('')
const fastestSplits = ref([])
const fastestSplitsLoading = ref(true)
const fastestSplitsError = ref('')
const worldRecordRecords = ref([])
const worldRecordLoading = ref(true)
const worldRecordError = ref(false)
const homepageLoading = ref(true)
let latestSplitCountsRequest = 0
let latestSplitLeadersRequest = 0

onMounted(() => {
    void loadHomepage()
})

async function loadHomepage() {
    await Promise.all([
        loadRecentCompletions(),
        loadSplitPeriod(selectedSplitDays.value),
        loadWorldRecordHistory()
    ])
    homepageLoading.value = false
}

function loadSplitPeriod(days) {
    return Promise.all([
        loadSplitCounts(days),
        loadSplitLeaders(days)
    ])
}

async function loadRecentCompletions() {
    try {
        completions.value = await fetchRecentGlobalCompletions()
    } catch (loadError) {
        console.error('Unable to load recent global completions:', loadError)
        error.value = 'Unable to load recent global completions. Please try again later.'
    }
    loading.value = false
}

async function loadSplitCounts(days) {
    const request = ++latestSplitCountsRequest
    splitCountsLoading.value = true
    splitCountsError.value = ''

    try {
        const counts = await fetchGlobalSplitCounts(days)
        if (request === latestSplitCountsRequest) splitCounts.value = counts
    } catch (loadError) {
        if (request !== latestSplitCountsRequest) return
        console.error('Unable to load Paceman split counts:', loadError)
        splitCountsError.value = 'Unable to load split counts. Please try again later.'
    } finally {
        if (request === latestSplitCountsRequest) splitCountsLoading.value = false
    }
}

async function loadSplitLeaders(days) {
    const request = ++latestSplitLeadersRequest
    topSplitRunnersLoading.value = true
    topSplitRunnersError.value = ''
    bestAverageSplitsLoading.value = true
    bestAverageSplitsError.value = ''
    fastestSplitsLoading.value = true
    fastestSplitsError.value = ''

    const results = await Promise.allSettled([
        fetchTopGlobalSplitRunners(days),
        fetchBestGlobalAverageSplits(days),
        fetchFastestGlobalSplits(days)
    ])
    if (request !== latestSplitLeadersRequest) return

    const [topResult, averageResult, fastestResult] = results
    if (topResult.status === 'fulfilled') {
        topSplitRunners.value = topResult.value
    } else {
        console.error('Unable to load top Paceman split runners:', topResult.reason)
        topSplitRunnersError.value = 'Unable to load top split runners. Please try again later.'
    }
    if (averageResult.status === 'fulfilled') {
        bestAverageSplits.value = averageResult.value
    } else {
        console.error('Unable to load best Paceman average splits:', averageResult.reason)
        bestAverageSplitsError.value = 'Unable to load best average splits. Please try again later.'
    }
    if (fastestResult.status === 'fulfilled') {
        fastestSplits.value = fastestResult.value
    } else {
        console.error('Unable to load fastest Paceman splits:', fastestResult.reason)
        fastestSplitsError.value = 'Unable to load fastest splits. Please try again later.'
    }

    topSplitRunnersLoading.value = false
    bestAverageSplitsLoading.value = false
    fastestSplitsLoading.value = false
}

async function loadWorldRecordHistory() {
    try {
        worldRecordRecords.value = await fetchWorldRecordProgression()
    } catch (loadError) {
        console.error('Unable to load world record history:', loadError)
        worldRecordError.value = true
    } finally {
        worldRecordLoading.value = false
    }
}

function formatCompletionTime(milliseconds) {
    const totalSeconds = Math.floor(milliseconds / 1000)
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
    return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function formatSplitCount(count) {
    return String(count).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')
}

function formatCompletionDate(value) {
    return new Intl.DateTimeFormat('en-GB', {
        day: '2-digit',
        month: 'long',
        year: 'numeric'
    }).format(new Date(value))
}
</script>
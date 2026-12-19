<template>
    <section v-if="!route.params.player1 || !route.params.player2" class="flex min-h-[calc(100vh-5rem)] items-start justify-center px-5 py-8 sm:px-8 lg:py-10">
        <div class="w-full max-w-2xl" @focusout="handleSearchFocusOut">
            <img src="@/assets/logo_only.png" alt="Graaph" class="mx-auto mb-7 h-20 w-auto sm:h-24" />
            <h1 class="text-center text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                VERSUS
            </h1>
            <form role="search" autocomplete="off" class="mt-20 w-full space-y-3" @submit.prevent="comparePlayers">
                <p class="text-left text-sm text-zinc-400 sm:text-base">
                    Enter two mc runner names to compare their statistics
                </p>
                <div class="relative">
                    <div class="flex border border-white/15 bg-[#151517] p-1.5 transition-colors focus-within:border-primarry">
                        <div class="flex min-w-0 flex-1 items-center gap-3 pl-3 sm:pl-4">
                            <label for="versus-player-one-search" class="sr-only">First Minecraft username</label>
                            <img
                                v-if="playerOne && selectedPlayerOne === playerOne"
                                :src="getRunnerHeadUrl(playerOne)"
                                :alt="`${playerOne} runner head`"
                                class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                            />
                            <svg v-else aria-hidden="true" class="h-5 w-5 shrink-0 text-zinc-500" viewBox="0 0 24 24" fill="none">
                                <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" stroke-width="1.7" />
                                <path d="m16 16 4.2 4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                            </svg>
                            <input
                                id="versus-player-one-search"
                                v-model="playerOne"
                                @focus="activePlayerInput = 1"
                                @input="selectedPlayerOne = ''"
                                autocomplete="off"
                                class="h-12 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-zinc-600"
                                placeholder="username 1"
                                type="search"
                            />
                        </div>
                    </div>
                    <div
                        v-if="activePlayerInput === 1 && filteredRecentPlayerOne.length"
                        class="absolute inset-x-0 top-full z-20 border border-white/10 bg-[#151517] shadow-xl shadow-black/30"
                    >
                        <h2 class="border-b border-white/10 px-4 py-3 text-xs font-medium uppercase tracking-[0.14em] text-zinc-500">
                            Recent players
                        </h2>
                        <ul class="search-history-scrollbar max-h-64 overflow-x-hidden overflow-y-auto">
                            <li v-for="player in filteredRecentPlayerOne" :key="player" class="border-b border-white/[0.06] last:border-b-0">
                                <button
                                    type="button"
                                    class="flex w-full min-w-0 items-center gap-3 px-4 py-2.5 text-left text-sm text-zinc-300 transition hover:bg-white/[0.03] hover:text-white focus-visible:bg-white/[0.03] focus-visible:outline-none"
                                    @click="selectRecentPlayer(player, 1)"
                                >
                                    <img
                                        :src="getRunnerHeadUrl(player)"
                                        :alt="`${player} runner head`"
                                        class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                                    />
                                    <span class="truncate">{{ player }}</span>
                                </button>
                            </li>
                        </ul>
                    </div>
                </div>
                <div class="relative">
                    <div class="flex border border-white/15 bg-[#151517] p-1.5 transition-colors focus-within:border-primarry">
                        <div class="flex min-w-0 flex-1 items-center gap-3 pl-3 sm:pl-4">
                            <label for="versus-player-two-search" class="sr-only">Second Minecraft username</label>
                            <img
                                v-if="playerTwo && selectedPlayerTwo === playerTwo"
                                :src="getRunnerHeadUrl(playerTwo)"
                                :alt="`${playerTwo} runner head`"
                                class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                            />
                            <svg v-else aria-hidden="true" class="h-5 w-5 shrink-0 text-zinc-500" viewBox="0 0 24 24" fill="none">
                                <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" stroke-width="1.7" />
                                <path d="m16 16 4.2 4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                            </svg>
                            <input
                                id="versus-player-two-search"
                                v-model="playerTwo"
                                @focus="activePlayerInput = 2"
                                @input="selectedPlayerTwo = ''"
                                autocomplete="off"
                                class="h-12 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-zinc-600"
                                placeholder="username 2"
                                type="search"
                            />
                        </div>
                    </div>
                    <div
                        v-if="activePlayerInput === 2 && filteredRecentPlayerTwo.length"
                        class="absolute inset-x-0 top-full z-20 border border-white/10 bg-[#151517] shadow-xl shadow-black/30"
                    >
                        <h2 class="border-b border-white/10 px-4 py-3 text-xs font-medium uppercase tracking-[0.14em] text-zinc-500">
                            Recent players
                        </h2>
                        <ul class="search-history-scrollbar max-h-64 overflow-x-hidden overflow-y-auto">
                            <li v-for="player in filteredRecentPlayerTwo" :key="player" class="border-b border-white/[0.06] last:border-b-0">
                                <button
                                    type="button"
                                    class="flex w-full min-w-0 items-center gap-3 px-4 py-2.5 text-left text-sm text-zinc-300 transition hover:bg-white/[0.03] hover:text-white focus-visible:bg-white/[0.03] focus-visible:outline-none"
                                    @click="selectRecentPlayer(player, 2)"
                                >
                                    <img
                                        :src="getRunnerHeadUrl(player)"
                                        :alt="`${player} runner head`"
                                        class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                                    />
                                    <span class="truncate">{{ player }}</span>
                                </button>
                            </li>
                        </ul>
                    </div>
                </div>
                <button
                    class="inline-flex h-12 w-full items-center justify-center gap-2 bg-primarry px-5 text-sm font-semibold text-white transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry disabled:cursor-not-allowed disabled:opacity-40"
                    :disabled="!playerOne.trim() || !playerTwo.trim()"
                    type="submit"
                >
                    Compare
                    <svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 20 20" fill="none">
                        <path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                    </svg>
                </button>
            </form>
            <p v-if="historyError" class="mt-3 text-sm text-red-200" role="alert">
                {{ historyError }}
            </p>
        </div>
    </section>
    <section v-else class="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
        <div class="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
            <div class="flex min-w-0 items-center">
                <div class="flex min-w-0 items-center gap-4">
                    <router-link
                        :to="{ name: 'Versus' }"
                        aria-label="Back to versus search"
                        class="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-white/10 bg-[#151517] text-zinc-400 transition hover:border-white/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
                    >
                        <svg aria-hidden="true" class="h-5 w-5" viewBox="0 0 24 24" fill="none">
                            <path d="M19 12H5m7 7-7-7 7-7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                    </router-link>
                    <PlayerDetails
                        v-if="comparisonPlayers[0]"
                        :advancedData="comparisonPlayers[0]"
                        :show-back-button="false"
                        hide-last-run-on-mobile
                        hide-completion-time-tooltip-on-mobile
                        hide-rank-on-mobile
                        reserve-rank-space
                        link-name
                    />
                </div>
                <PlayerDetails
                    v-if="comparisonPlayers[1]"
                    class="ml-6 sm:ml-8"
                    :advancedData="comparisonPlayers[1]"
                    :show-back-button="false"
                    hide-last-run-on-mobile
                    hide-completion-time-tooltip-on-mobile
                    hide-rank-on-mobile
                    :invert-name-and-rank-colors="true"
                    link-name
                />
            </div>
            <div class="flex shrink-0 items-center gap-3">
                <div class="relative">
                    <select
                        id="versus-period"
                        v-model="selectedDays"
                        class="h-10 appearance-none border border-white/15 bg-[#151517] px-3 pr-9 text-sm text-white outline-none transition hover:border-primarry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
                    >
                        <option :value="1">24 Hours</option>
                        <option :value="7">7 Days</option>
                        <option :value="30">30 Days</option>
                        <option :value="9999">All time</option>
                    </select>
                    <svg
                        class="pointer-events-none absolute right-3 top-1/2 h-4 w-4 -translate-y-1/2 text-zinc-400"
                        xmlns="http://www.w3.org/2000/svg"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        stroke-width="2"
                        aria-hidden="true"
                    >
                        <path stroke-linecap="round" stroke-linejoin="round" d="m6 9 6 6 6-6" />
                    </svg>
                </div>
            </div>
        </div>
        <div v-if="comparisonLoading" class="mt-6 border border-primarry bg-[#151517] px-5 py-4 text-sm text-zinc-300" role="status">
            Loading versus statistics...
        </div>
        <div v-else class="mt-6 grid min-w-0 gap-4 lg:grid-cols-2">
            <p v-if="comparisonError" class="border border-red-500 bg-[#151517] px-5 py-4 text-sm text-red-200 lg:col-span-2" role="alert">
                {{ comparisonError }}
            </p>
            <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
                <div class="mb-4 border-b border-white/10 pb-3">
                    <h2 class="text-sm font-semibold text-zinc-100">SPLIT COUNTERS <span class="text-zinc-400">- {{ selectedPeriodName }}</span></h2>
                    <p class="mt-1 text-xs text-zinc-500">Number of runs per split</p>
                </div>
                <BarChartSplitStats
                    :advancedData="comparisonStats[0]"
                    :comparisonData="comparisonStats[1]"
                />
            </article>
            <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
                <div class="mb-4 border-b border-white/10 pb-3">
                    <h2 class="text-sm font-semibold text-zinc-100">SPLIT TIMINGS <span class="text-zinc-400">- {{ selectedPeriodName }}</span></h2>
                    <p class="mt-1 text-xs text-zinc-500">Average/Fastest split times</p>
                </div>
                <BarChartAvgFastestSplit
                    :advancedData="comparisonStats[0]"
                    :comparisonData="comparisonStats[1]"x
                />
            </article>
            <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
                <div class="mb-10 border-b border-white/10 pb-3">
                    <h2 class="text-sm font-semibold text-zinc-100">SPLIT RANKINGS <span class="text-zinc-400">- {{ selectedPeriodName }}</span></h2>
                    <p class="mt-1 text-xs text-zinc-500">Average/Fastest split rankings</p>
                </div>
                <SplitRankingCharts
                    :advancedData="comparisonStats[0]"
                    :comparisonData="comparisonStats[1]"
                />
            </article>
            <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4">
                <div class="mb-4 border-b border-white/10 pb-3">
                    <div class="flex flex-col items-start gap-2 sm:flex-row sm:items-center sm:justify-between">
                        <h2 class="self-start text-sm font-semibold text-zinc-100">
                            INDIVIDUAL SPLIT DISTRIBUTION <span class="text-zinc-400">- {{ selectedPeriodName }}</span>
                        </h2>
                        <div class="inline-flex shrink-0 border border-white/10 p-0.5" role="group" aria-label="Split distribution pages">
                        <button
                            type="button"
                            class="px-3 py-1.5 text-xs font-medium transition"
                            :class="splitDistributionPage === 1
                                ? 'bg-white/10 text-white'
                                : 'text-zinc-400 hover:text-white'"
                            :aria-pressed="splitDistributionPage === 1"
                            @click="splitDistributionPage = 1"
                        >
                            1
                        </button>
                        <button
                            type="button"
                            class="px-3 py-1.5 text-xs font-medium transition"
                            :class="splitDistributionPage === 2
                                ? 'bg-white/10 text-white'
                                : 'text-zinc-400 hover:text-white'"
                            :aria-pressed="splitDistributionPage === 2"
                            @click="splitDistributionPage = 2"
                        >
                            2
                        </button>
                        </div>
                    </div>
                    <p class="mt-1 text-xs text-zinc-500 sm:-mt-2">
                        Distribution of individual split times
                    </p>
                </div>
                <VersusSplitDistributionChart
                    :segment-times="comparisonSegmentTimes"
                    :nicknames="comparisonPlayers.map(player => player.nickname)"
                    :selected-days="selectedDays"
                    :page="splitDistributionPage"
                />
            </article>
            <article class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-4 pt-3 sm:px-5 sm:pb-5 sm:pt-4 lg:col-span-2">
                <div class="mb-4 border-b border-white/10 pb-3">
                    <h2 class="text-sm font-semibold text-zinc-100">PERSONAL BEST HISTORY</h2>
                </div>
                <p v-if="comparisonProgressionError" class="mb-4 text-sm text-red-200" role="alert">
                    Unable to load progression data for one or both runners.
                </p>
                <PlayerProgressionChart
                    :records="comparisonProgressions[0] ?? []"
                    :comparison-records="comparisonProgressions[1] ?? []"
                    :nickname="comparisonPlayers[0]?.nickname ?? ''"
                    :comparison-nickname="comparisonPlayers[1]?.nickname ?? ''"
                    :loading="false"
                />
            </article>
        </div>
    </section>
</template>

<script setup>
import { computed, onMounted, ref, watch } from 'vue'
import { useRoute, useRouter } from 'vue-router'
import PlayerDetails from '@/components/PlayerDetails.vue'
import BarChartSplitStats from '@/components/BarChartSplitStats.vue'
import BarChartAvgFastestSplit from '@/components/BarChartAvgFastestSplit.vue'
import SplitRankingCharts from '@/components/SplitRankingCharts.vue'
import PlayerProgressionChart from '@/components/PlayerProgressionChart.vue'
import VersusSplitDistributionChart from '@/components/VersusSplitDistributionChart.vue'
import {
    fetchPlayerProgression,
    fetchPlayerRunHistory,
    fetchSharedSplitStats,
    getPlayerCompletionStatsByDay,
    getPlayerDataByDay,
    getPlayerSegmentTimesForAllPeriods,
    getDataLeaderboardByPlayer,
    getMinecraftProfileName,
    getRunnerHeadUrl,
    trimAllDataByPlayerId
} from '@/services/playerService.js'
import { loadRecentPlayers, saveRecentPlayer as persistRecentPlayer } from '@/services/recentPlayerSearches.js'

const route = useRoute()
const router = useRouter()
const playerOne = ref('')
const playerTwo = ref('')
const selectedPlayerOne = ref('')
const selectedPlayerTwo = ref('')
const recentPlayers = ref([])
const activePlayerInput = ref(0)
const historyError = ref('')
const comparisonPlayers = ref([])
const comparisonRuns = ref(null)
const comparisonRequestedNames = ref([])
const comparisonStats = ref([])
const comparisonProgressions = ref([])
const comparisonProgressionError = ref(false)
const comparisonLoading = ref(false)
const comparisonError = ref('')
const selectedDays = ref(9999)
const splitDistributionPage = ref(1)
const comparisonSegmentTimes = computed(() => {
    if (!comparisonRuns.value) return []
    return comparisonRuns.value.map((runs, index) =>
        getPlayerSegmentTimesForAllPeriods(runs, comparisonRequestedNames.value[index] ?? '')
    )
})
let latestComparisonRequest = 0
let latestComparisonStatsRequest = 0
const filteredRecentPlayerOne = computed(() => filterRecentPlayers(playerOne.value, playerTwo.value))
const filteredRecentPlayerTwo = computed(() => filterRecentPlayers(playerTwo.value, playerOne.value))
const selectedPeriodName = computed(() => ({
    1: '24 HOURS',
    7: '7 DAYS',
    30: '30 DAYS',
    9999: 'ALL TIME'
}[selectedDays.value]))

function filterRecentPlayers(query, excludedPlayer) {
    const normalizedQuery = query.trim().toLowerCase()
    const normalizedExcludedPlayer = excludedPlayer.trim().toLowerCase()
    return recentPlayers.value.filter(player => {
        const normalizedPlayer = player.toLowerCase()
        return normalizedPlayer !== normalizedExcludedPlayer
            && (!normalizedQuery || normalizedPlayer.includes(normalizedQuery))
    })
}

function loadPlayerHistory() {
    try {
        recentPlayers.value = loadRecentPlayers()
    } catch (error) {
        console.error('Unable to load recent player searches:', error)
        historyError.value = 'Unable to load recent player searches from this browser.'
    }
}

function savePlayerToHistory(name) {
    try {
        recentPlayers.value = persistRecentPlayer(name, recentPlayers.value)
        historyError.value = ''
    } catch (error) {
        console.error('Unable to save recent player searches:', error)
        historyError.value = 'Unable to save recent player searches in this browser.'
    }
}

function selectRecentPlayer(name, playerInput) {
    if (playerInput === 1) {
        playerOne.value = name
        selectedPlayerOne.value = name
    } else {
        playerTwo.value = name
        selectedPlayerTwo.value = name
    }
    savePlayerToHistory(name)
    activePlayerInput.value = 0
}

function handleSearchFocusOut(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
        activePlayerInput.value = 0
    }
}

watch(
    () => [route.params.player1, route.params.player2],
    ([firstPlayer, secondPlayer]) => {
        playerOne.value = typeof firstPlayer === 'string' ? firstPlayer : ''
        playerTwo.value = typeof secondPlayer === 'string' ? secondPlayer : ''
        if (playerOne.value && playerTwo.value) {
            void loadComparison(playerOne.value, playerTwo.value)
        } else {
            latestComparisonRequest++
            latestComparisonStatsRequest++
            comparisonPlayers.value = []
            comparisonRuns.value = null
            comparisonRequestedNames.value = []
            comparisonStats.value = []
            comparisonProgressions.value = []
            comparisonProgressionError.value = false
            comparisonLoading.value = false
            comparisonError.value = ''
        }
    },
    { immediate: true }
)

watch(selectedDays, () => {
    if (comparisonRuns.value && comparisonRequestedNames.value.length === 2) {
        void loadComparisonStats(latestComparisonRequest)
    }
})

async function loadComparison(firstPlayer, secondPlayer) {
    const request = ++latestComparisonRequest
    latestComparisonStatsRequest++
    const players = [firstPlayer, secondPlayer]
    comparisonPlayers.value = players.map(nickname => ({ nickname }))
    comparisonRuns.value = null
    comparisonRequestedNames.value = players
    comparisonStats.value = []
    comparisonProgressions.value = []
    comparisonProgressionError.value = false
    comparisonLoading.value = true
    comparisonError.value = ''

    const results = await Promise.all(players.map(player =>
        Promise.allSettled([
            getDataLeaderboardByPlayer(player),
            getMinecraftProfileName(player),
            fetchPlayerRunHistory(player),
            fetchPlayerProgression(player)
        ])
    ))
    if (request !== latestComparisonRequest) return

    let hasError = false
    comparisonRuns.value = results.map(([, , historyResult]) =>
        historyResult.status === 'fulfilled' ? historyResult.value : []
    )
    comparisonProgressions.value = results.map(([, , , progressionResult], index) => {
        if (progressionResult.status === 'rejected') {
            console.error(`Unable to load player progression for ${players[index]}:`, progressionResult.reason)
            comparisonProgressionError.value = true
            return []
        }
        return progressionResult.value
    })
    comparisonPlayers.value = results.map(([rankResult, profileResult, historyResult], index) => {
        const nickname = profileResult.status === 'fulfilled' ? profileResult.value : players[index]
        if (profileResult.status === 'rejected') {
            console.error(`Unable to load Minecraft profile for ${players[index]}:`, profileResult.reason)
            hasError = true
        }
        let lastRun = null
        if (historyResult.status === 'rejected') {
            console.error(`Unable to load Paceman player history for ${players[index]}:`, historyResult.reason)
            hasError = true
        } else {
            lastRun = historyResult.value.reduce((latest, run) =>
                !latest || run.insertTime > latest ? run.insertTime : latest, null)
        }
        if (rankResult.status === 'rejected') {
            console.error(`Unable to load leaderboard rank for ${players[index]}:`, rankResult.reason)
            hasError = true
            return { nickname, lastRun }
        }
        return {
            nickname,
            lastRun,
            place: rankResult.value?.place,
            completionTime: rankResult.value?.completionTime
        }
    })
    if (hasError) comparisonError.value = 'Unable to load some player data.'
    await loadComparisonStats(request)
}

async function fetchSharedRankingForPeriod(nickname, days) {
    try {
        return await fetchSharedSplitStats(nickname, days)
    } catch (error) {
        console.error(`Unable to load shared AA rankings for ${days} days:`, error)
        return null
    }
}

function getComparisonAdvancedData(runs, nickname, displayName, days, sharedRanking) {
    const playerData = getPlayerDataByDay(runs, days, nickname)
    const advancedData = trimAllDataByPlayerId(playerData, nickname)
    const playerRuns = runs.filter(run =>
        typeof run?.nickname === 'string' &&
        run.nickname.trim().toLowerCase() === nickname.trim().toLowerCase()
    )
    const completionStats = sharedRanking
        ? sharedRanking.completionStats
        : getPlayerCompletionStatsByDay(playerRuns, days)

    if (sharedRanking) {
        for (const [split, sharedStats] of Object.entries(sharedRanking.stats)) {
            if (advancedData.data[split]) Object.assign(advancedData.data[split], sharedStats)
        }
    }

    return {
        ...advancedData,
        nickname: displayName,
        completionCount: completionStats.counter,
        completionStats
    }
}

async function loadComparisonStats(request) {
    const statsRequest = ++latestComparisonStatsRequest
    const days = selectedDays.value
    if (!comparisonRuns.value || comparisonRequestedNames.value.length !== 2) return
    comparisonLoading.value = true
    const sharedRankings = await Promise.all(comparisonRequestedNames.value.map(nickname =>
        fetchSharedRankingForPeriod(nickname, days)
    ))
    if (request !== latestComparisonRequest || statsRequest !== latestComparisonStatsRequest) return

    comparisonStats.value = comparisonRequestedNames.value.map((nickname, index) =>
        getComparisonAdvancedData(
            comparisonRuns.value[index] ?? [],
            nickname,
            comparisonPlayers.value[index].nickname,
            days,
            sharedRankings[index]
        )
    )
    comparisonLoading.value = false
}

function comparePlayers() {
    const firstPlayer = playerOne.value.trim()
    const secondPlayer = playerTwo.value.trim()
    if (!firstPlayer || !secondPlayer) return

    savePlayerToHistory(firstPlayer)
    savePlayerToHistory(secondPlayer)
    router.push({
        name: 'VersusPlayers',
        params: { player1: firstPlayer, player2: secondPlayer }
    })
}

onMounted(loadPlayerHistory)
</script>

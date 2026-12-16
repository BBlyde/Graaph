<template>
  <section class="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
    <header class="mx-auto mb-6 flex max-w-3xl flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
      <div>
        <h1 class="text-2xl font-bold text-white sm:text-3xl">LEADERBOARD</h1>
      </div>
      <div class="flex justify-start sm:justify-end">
        <label for="leaderboard-board" class="sr-only">Leaderboard board</label>
        <div class="relative inline-flex">
          <select
            id="leaderboard-board"
            :value="selectedBoard"
            class="h-10 appearance-none border border-white/15 bg-[#151517] px-3 pr-9 text-sm text-white outline-none transition hover:border-primarry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry disabled:opacity-50"
            :disabled="loading"
            @change="selectBoard($event.target.value)"
          >
            <option v-for="board in leaderboardBoards" :key="board.value" :value="board.value">
              {{ board.label }}
            </option>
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
    </header>

    <div v-if="!loading" class="mx-auto mb-4 max-w-3xl">
      <label for="leaderboard-search" class="sr-only">Username</label>
      <div class="relative">
        <svg aria-hidden="true" class="pointer-events-none absolute left-3 top-1/2 h-5 w-5 -translate-y-1/2 text-zinc-500" viewBox="0 0 24 24" fill="none">
          <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" stroke-width="1.7" />
          <path d="m16 16 4.2 4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
        </svg>
        <input
          id="leaderboard-search"
          v-model="searchQuery"
          type="text"
          role="searchbox"
          autocomplete="off"
          placeholder="username"
          class="h-12 w-full border bg-[#151517] pl-12 pr-4 text-sm font-medium text-white placeholder:text-zinc-500 transition-colors focus:outline-none"
          :class="searchQuery ? 'border-primarry' : 'border-white/10 focus:border-primarry'"
        />
      </div>
    </div>

    <div v-if="loading" class="mx-auto max-w-3xl border border-primarry bg-[#151517] px-5 py-4 text-sm text-zinc-300" role="status">
      Loading leaderboard...
    </div>
    <div v-else-if="error" class="mx-auto max-w-3xl border border-red-900/60 border-l-2 border-l-red-500 bg-[#151517] px-5 py-4 text-sm text-red-200" role="alert">
      {{ error }}
    </div>
    <div
      v-else-if="filteredResults.length"
      class="mx-auto max-w-3xl overflow-x-auto border border-white/10 bg-[#151517]"
      role="region"
      aria-label="Leaderboard. Scroll horizontally to see all results."
      tabindex="0"
    >
      <table class="w-full min-w-[20rem] text-left text-sm sm:min-w-[32rem]">
        <thead class="border-b border-white/10 text-xs uppercase tracking-wider text-zinc-500">
          <tr>
            <th scope="col" class="w-16 py-3 pl-4 pr-2 font-medium">#</th>
            <th scope="col" class="px-2 py-3 font-medium">Player</th>
            <th scope="col" class="px-4 py-3 text-right font-medium">Time</th>
          </tr>
        </thead>
        <tbody class="divide-y divide-white/10">
          <tr
            v-for="(result, index) in filteredResults"
            :key="index"
            class="leaderboard-row text-zinc-200 transition-colors hover:bg-white/[0.06]"
            :class="index % 2 === 0 ? 'bg-white/[0.025]' : 'bg-transparent'"
          >
            <td class="py-3 pl-4 pr-2 font-semibold" style="color: var(--color-primarry)">
              <router-link
                v-if="playerStatsRoute(result)"
                :to="playerStatsRoute(result)"
                class="-mx-4 -my-3 block px-4 py-3 focus-visible:outline focus-visible:outline-2 focus-visible:outline-primarry"
                :aria-label="`Open stats for ${result.players.join(', ')}`"
              >
                {{ result.place }}
              </router-link>
              <span v-else>{{ result.place }}</span>
            </td>
            <td class="leaderboard-player-cell px-2 py-3" @mousemove="updateTooltipPosition($event)">
              <div
                :ref="runnerListRef(result)"
                class="relative -mx-2 -my-3 w-full"
                :title="hasRunnerTooltip ? `${result.date}\n${result.players.join(', ')}` : undefined"
              >
                <div
                  class="flex min-h-14 w-full flex-nowrap items-center gap-x-3 overflow-hidden px-2 py-3"
                  data-visible-runner-list
                >
                  <span
                    v-for="player in visibleRunners(result)"
                    :key="player"
                    class="inline-flex flex-none items-center gap-2 whitespace-nowrap"
                  >
                    <router-link
                      v-if="runnerStatsRoute(player)"
                      :to="runnerStatsRoute(player)"
                      class="inline-flex items-center gap-2"
                      :aria-label="`Open stats for ${player}`"
                    >
                      <img
                        :src="getRunnerHeadUrl(player)"
                        :alt="`${player} runner head`"
                        class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                      />
                      <span class="font-medium text-white">{{ player }}</span>
                    </router-link>
                    <template v-else>
                      <img
                        :src="getRunnerHeadUrl(player)"
                        :alt="`${player} runner head`"
                        class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                      />
                      <span class="font-medium text-white">{{ player }}</span>
                    </template>
                  </span>
                  <span
                    v-if="hasHiddenRunners(result)"
                    class="inline-flex flex-none items-center text-zinc-400"
                  >
                    +{{ hiddenRunnerCount(result) }}
                  </span>
                </div>
                <div
                  v-if="hasRunnerTooltip"
                  :style="tooltipPosition"
                  class="leaderboard-runner-tooltip pointer-events-none fixed z-20 hidden max-h-[calc(100vh-1rem)] max-w-sm overflow-y-auto whitespace-normal border border-white/15 bg-[#101011] px-3 py-2 text-xs text-white shadow-lg"
                  role="tooltip"
                >
                  <div class="text-[#27AE60]">{{ result.date }}</div>
                  <div class="mt-1 space-y-1">
                    <div
                      v-for="player in result.players"
                      :key="player"
                      class="flex items-center gap-2"
                    >
                      <img
                        :src="getRunnerHeadUrl(player)"
                        :alt="`${player} runner head`"
                        class="h-5 w-5 shrink-0 border border-white/10 object-cover"
                      />
                      <span>{{ player }}</span>
                    </div>
                  </div>
                </div>
              </div>
              <div
                data-runner-measurement
                class="pointer-events-none invisible fixed left-[-10000px] top-0 flex w-max gap-x-3 whitespace-nowrap"
                aria-hidden="true"
              >
                <span
                  v-for="(player, index) in result.players"
                  :key="`measure-${index}`"
                  data-runner-chip
                  class="inline-flex flex-none items-center gap-2 whitespace-nowrap"
                >
                  <span
                    class="h-8 w-8 shrink-0 border border-white/10"
                  ></span>
                  <span class="font-medium text-white">{{ player }}</span>
                </span>
                <span
                  v-for="count in result.players.length"
                  :key="`overflow-${count}`"
                  :data-overflow-count="count"
                  class="inline-flex flex-none items-center text-zinc-400"
                >
                  +{{ count }}
                </span>
              </div>
            </td>
            <td class="whitespace-nowrap px-4 py-3 text-right tabular-nums" style="color: var(--color-primarry)">
              <router-link
                v-if="playerStatsRoute(result)"
                :to="playerStatsRoute(result)"
                class="-mx-4 -my-3 block px-4 py-3"
                tabindex="-1"
                aria-hidden="true"
              >
                {{ result.completionTime }}
              </router-link>
              <span v-else>{{ result.completionTime }}</span>
            </td>
          </tr>
        </tbody>
      </table>
    </div>
    <div v-else-if="!loading && !error && results.length" class="mx-auto max-w-3xl border border-white/10 border-l-2 border-l-zinc-500 bg-[#151517] px-5 py-4 text-sm text-zinc-400" role="status">
      No such player.
    </div>
    <div v-else-if="!loading && !error" class="border border-white/10 border-l-2 border-l-zinc-500 bg-[#151517] px-5 py-4 text-sm text-zinc-400" role="status">
      No leaderboard entries available.
    </div>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref } from 'vue'
import { getAllLeaderboardData, getRunnerHeadUrl, leaderboardBoardOptions } from '@/services/playerService.js'

const results = ref([])
const searchQuery = ref('')
const filteredResults = computed(() => {
  const query = searchQuery.value.trim().toLowerCase()
  if (!query) return results.value
  return results.value.filter(result => result.players.some(player => player.toLowerCase().includes(query)))
})
const loading = ref(false)
const error = ref('')
const selectedBoard = ref('aa')
const leaderboardBoards = leaderboardBoardOptions
const leaderboardCache = new Map()
const visibleRunnerCounts = ref(new Map())
const hasRunnerTooltip = computed(() => !['aa', 'thunderless'].includes(selectedBoard.value))
const tooltipPosition = ref({ left: '0px', top: '0px' })
const runnerListElements = new Map()
const runnerListRefCallbacks = new Map()
let latestLeaderboardRequest = 0
let runnerListResizeObserver = null
let runnerListMeasureFrame = 0

function updateTooltipPosition(event) {
  const tooltip = event.currentTarget.querySelector('.leaderboard-runner-tooltip')
  if (!tooltip) return

  const bounds = tooltip.getBoundingClientRect()
  const offset = 14
  const margin = 8
  tooltipPosition.value = {
    left: `${Math.min(event.clientX + offset, Math.max(margin, window.innerWidth - bounds.width - margin))}px`,
    top: `${Math.min(event.clientY + offset, Math.max(margin, window.innerHeight - bounds.height - margin))}px`
  }
}

function visibleRunners(result) {
  const count = visibleRunnerCounts.value.get(runnerResultKey(result)) ?? Math.min(3, result.players.length)
  return result.players.slice(0, count)
}

function runnerResultKey(result) {
  return `${result.place}:${result.completionTime}:${result.players.join('|')}`
}

function hasHiddenRunners(result) {
  return visibleRunners(result).length < result.players.length
}

function hiddenRunnerCount(result) {
  return result.players.length - visibleRunners(result).length
}

function runnerListRef(result) {
  const key = runnerResultKey(result)
  let callback = runnerListRefCallbacks.get(key)
  if (!callback) {
    callback = element => setRunnerListElement(key, element)
    runnerListRefCallbacks.set(key, callback)
  }
  return callback
}

function setRunnerListElement(key, element) {
  const previous = runnerListElements.get(key)
  if (previous === element) return
  if (previous) runnerListResizeObserver?.unobserve(previous)
  if (!element) {
    runnerListElements.delete(key)
    runnerListRefCallbacks.delete(key)
    visibleRunnerCounts.value.delete(key)
    return
  }
  runnerListElements.set(key, element)
  runnerListResizeObserver?.observe(element)
  scheduleRunnerListMeasure()
}

function scheduleRunnerListMeasure() {
  if (runnerListMeasureFrame || typeof window === 'undefined') return
  runnerListMeasureFrame = window.requestAnimationFrame(() => {
    runnerListMeasureFrame = 0
    measureVisibleRunnerCounts()
  })
}

function measureVisibleRunnerCounts() {
  for (const [key, element] of runnerListElements) {
    const measurement = element.parentElement?.querySelector('[data-runner-measurement]')
    if (!measurement) continue

    const runnerWidths = [...measurement.querySelectorAll('[data-runner-chip]')]
      .map(runner => runner.getBoundingClientRect().width)
    const overflowWidths = new Map(
      [...measurement.querySelectorAll('[data-overflow-count]')].map(indicator => [
        Number(indicator.dataset.overflowCount),
        indicator.getBoundingClientRect().width
      ])
    )
    const gap = Number.parseFloat(window.getComputedStyle(measurement).columnGap) || 0
    const visibleList = element.querySelector('[data-visible-runner-list]')
    if (!visibleList) continue
    const visibleListStyle = window.getComputedStyle(visibleList)
    const availableWidth = visibleList.clientWidth -
      Number.parseFloat(visibleListStyle.paddingLeft) -
      Number.parseFloat(visibleListStyle.paddingRight)
    let visibleCount = 0
    let runnerWidth = 0

    for (let count = 1; count <= runnerWidths.length; count++) {
      runnerWidth += runnerWidths[count - 1] + (count > 1 ? gap : 0)
      const hiddenCount = runnerWidths.length - count
      const requiredWidth = runnerWidth + (
        hiddenCount > 0
          ? gap + (overflowWidths.get(hiddenCount) ?? 0)
          : 0
      )
      if (requiredWidth > availableWidth) break
      visibleCount = count
    }

    visibleCount = Math.max(visibleCount, 1)
    if (visibleRunnerCounts.value.get(key) !== visibleCount) {
      visibleRunnerCounts.value.set(key, visibleCount)
    }
  }
}

function playerStatsRoute(result) {
  const player = result.players[0]
  return runnerStatsRoute(player)
}

function runnerStatsRoute(player) {
  return player ? { name: 'PlayerStats', params: { id: player } } : null
}

function selectBoard(board) {
  if (board === selectedBoard.value || loading.value) return
  selectedBoard.value = board
  loadLeaderboard(board)
}

async function loadLeaderboard(board = selectedBoard.value) {
  const request = ++latestLeaderboardRequest
  error.value = ''

  if (leaderboardCache.has(board)) {
    results.value = leaderboardCache.get(board)
    loading.value = false
    return
  }

  loading.value = true

  try {
    const leaderboard = await getAllLeaderboardData(board)
    leaderboardCache.set(board, leaderboard)
    if (request === latestLeaderboardRequest) results.value = leaderboard
  } catch (e) {
    console.error('Unable to load leaderboard:', e)
    if (request === latestLeaderboardRequest) error.value = 'Unable to load the leaderboard.'
  } finally {
    if (request === latestLeaderboardRequest) loading.value = false
  }
}

onMounted(() => {
  if (typeof ResizeObserver !== 'undefined') {
    runnerListResizeObserver = new ResizeObserver(scheduleRunnerListMeasure)
    for (const element of runnerListElements.values()) runnerListResizeObserver.observe(element)
  }
  scheduleRunnerListMeasure()
  void loadLeaderboard()
})

onBeforeUnmount(() => {
  runnerListResizeObserver?.disconnect()
  if (runnerListMeasureFrame && typeof window !== 'undefined') {
    window.cancelAnimationFrame(runnerListMeasureFrame)
  }
})
</script>

<style scoped>
.leaderboard-player-cell:hover .leaderboard-runner-tooltip {
  display: block;
}
</style>

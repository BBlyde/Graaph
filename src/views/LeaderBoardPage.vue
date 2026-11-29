<template>
  <section class="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
    <header class="mx-auto mb-6 flex max-w-3xl flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
      <div>
        <h1 class="text-2xl font-bold text-white sm:text-3xl">{{ selectedBoard === 'aa' ? 'AA' : 'Thunderless' }} Leaderboard</h1>
      </div>
      <div class="flex justify-end">
        <div class="inline-flex border border-white/10 p-0.5" role="group" aria-label="Leaderboard board">
          <button
            v-for="board in leaderboardBoards"
            :key="board.value"
            type="button"
            class="px-3 py-1.5 text-xs font-medium transition"
            :class="selectedBoard === board.value ? 'bg-white/10 text-white' : 'text-zinc-400 hover:text-white'"
            :aria-pressed="selectedBoard === board.value"
            :disabled="loading"
            @click="selectBoard(board.value)"
          >
            {{ board.label }}
          </button>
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
    <div v-else-if="filteredResults.length" class="mx-auto max-w-3xl overflow-x-auto border border-white/10 bg-[#151517]">
      <table class="w-full min-w-[32rem] text-left text-sm">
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
            class="text-zinc-200 transition-colors hover:bg-white/[0.06]"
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
            <td class="px-2 py-3">
              <router-link
                v-if="playerStatsRoute(result)"
                :to="playerStatsRoute(result)"
                class="-mx-2 -my-3 flex min-h-14 w-full items-center px-2 py-3"
                tabindex="-1"
                aria-hidden="true"
              >
                <span v-for="(player, playerIndex) in result.players" :key="player" class="inline-flex items-center gap-2">
                  <span v-if="playerIndex > 0" class="mx-1 text-zinc-500">,</span>
                  <img
                    :src="getRunnerHeadUrl(player)"
                    :alt="`${player} runner head`"
                    class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                  />
                  <span class="font-medium text-white">{{ player }}</span>
                </span>
              </router-link>
              <span v-else v-for="(player, playerIndex) in result.players" :key="player" class="inline-flex items-center gap-2">
                <span v-if="playerIndex > 0" class="mx-1 text-zinc-500">,</span>
                <img
                  :src="getRunnerHeadUrl(player)"
                  :alt="`${player} runner head`"
                  class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                />
                <span class="font-medium text-white">{{ player }}</span>
              </span>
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
    <div v-else-if="results.length" class="mx-auto max-w-3xl border border-white/10 border-l-2 border-l-zinc-500 bg-[#151517] px-5 py-4 text-sm text-zinc-400" role="status">
      No players match your search.
    </div>
    <div v-else class="border border-white/10 border-l-2 border-l-zinc-500 bg-[#151517] px-5 py-4 text-sm text-zinc-400" role="status">
      No leaderboard entries available.
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { getAllLeaderboardData, getRunnerHeadUrl } from '@/services/playerService.js'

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
const leaderboardBoards = [
  { value: 'aa', label: 'AA' },
  { value: 'thunderless', label: 'Thunderless' }
]
const leaderboardCache = new Map()
let latestLeaderboardRequest = 0

function playerStatsRoute(result) {
  const player = result.players[0]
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

onMounted(loadLeaderboard)
</script>

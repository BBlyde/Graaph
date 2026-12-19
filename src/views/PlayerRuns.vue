<template>
  <section class="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
    <div class="space-y-6">
      <div class="flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
        <PlayerDetails
          :advancedData="playerHeaderData"
          :back-to="{ name: 'PlayerStats', params: { id: nickname } }"
          back-label="Back to player stats"
        />
      </div>

      <div v-if="loading" class="border border-primarry bg-[#151517] px-5 py-4 text-sm text-zinc-300" role="status">
        LOADING RUN HISTORY...
      </div>
      <div v-else-if="error" class="border border-red-500 bg-[#151517] px-5 py-4 text-sm text-red-200" role="alert">
        {{ error }}
      </div>
      <template v-else>
        <div v-if="runs.length === 0" class="border border-white/10 bg-[#151517] px-5 py-4 text-sm text-zinc-400" role="status">
          No runs found for {{ playerHeaderData.nickname }}.
        </div>
        <template v-else>
          <div
            ref="tableContainer"
            class="max-h-[70vh] overflow-auto border border-white/10 bg-[#151517]"
            role="region"
            aria-label="Player run history table. Scroll horizontally to see all split times."
            tabindex="0"
            @scroll.passive="handleTableScroll"
          >
            <table class="w-full min-w-[900px] table-fixed border-collapse text-left text-sm">
              <thead class="sticky top-0 z-10 bg-[#1b1b1d] text-xs uppercase tracking-wide text-zinc-400">
                <tr>
                  <th scope="col" class="sticky left-0 z-20 border-b border-white/10 bg-[#1b1b1d] px-4 py-3 font-medium">Date</th>
                  <th
                    v-for="split in splitColumns"
                    :key="split.key"
                    scope="col"
                    class="border-b border-white/10 px-4 py-3 font-medium"
                  >
                    {{ split.label }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/5">
                <tr
                  v-for="(run, index) in visibleRuns"
                  :key="run.id ?? `${run.insertTime}-${index}`"
                  class="group transition-colors hover:bg-white/[0.03]"
                >
                  <td class="sticky left-0 z-[1] whitespace-nowrap bg-[#151517] px-4 py-2.5 text-zinc-300 transition-colors group-hover:bg-[#1c1c1e]">
                    <span class="inline-flex items-center gap-2">
                      <span
                        v-if="run.twitch"
                        role="img"
                        aria-label="Lived"
                        tabindex="0"
                        class="inline-block h-2 w-2 shrink-0 bg-primarry outline-none"
                        @mouseenter="showRunDateTooltip(run.insertTime, $event, 'Lived')"
                        @mouseleave="hideRunDateTooltip"
                        @focus="showRunDateTooltip(run.insertTime, $event, 'Lived')"
                        @blur="hideRunDateTooltip"
                      >
                      </span>
                      <time
                        :datetime="run.insertTime"
                        :aria-label="`${formatRelativeRunDate(run.insertTime)}, ${formatRunTooltipDate(run.insertTime)}`"
                        class="group relative outline-none"
                        tabindex="0"
                        @mouseenter="showRunDateTooltip(run.insertTime, $event)"
                        @mouseleave="hideRunDateTooltip"
                        @focus="showRunDateTooltip(run.insertTime, $event)"
                        @blur="hideRunDateTooltip"
                      >
                        {{ formatRelativeRunDate(run.insertTime) }}
                      </time>
                    </span>
                  </td>
                  <td
                    v-for="split in splitColumns"
                    :key="split.key"
                    class="whitespace-nowrap px-4 py-2.5 font-mono tabular-nums text-zinc-300"
                  >
                    {{ formatSplitTime(run[split.key]) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="flex justify-end">
            <span class="text-sm text-zinc-400" aria-live="polite">
              {{ visibleRuns.length }} of {{ runs.length }} runs
            </span>
          </div>
        </template>
      </template>
    </div>
    <Teleport to="body">
      <span
        v-if="activeRunDateTooltip"
        ref="runDateTooltipElement"
        :style="{ left: `${activeRunDateTooltip.left}px`, top: `${activeRunDateTooltip.top}px` }"
        :class="{ invisible: !activeRunDateTooltip.positioned }"
        class="pointer-events-none fixed z-[100] whitespace-nowrap rounded border border-white/15 bg-[#101011] px-2 py-1 font-primary text-xs text-white shadow-lg"
        role="tooltip"
      >
        {{ activeRunDateTooltip.text }}
      </span>
    </Teleport>
  </section>
</template>

<script setup>
import { computed, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useRoute } from 'vue-router'
import PlayerDetails from '@/components/PlayerDetails.vue'
import {
  formatRelativeRunDate,
  formatRunTooltipDate,
  useRunDateTooltip
} from '@/composables/useRunDateTooltip.js'
import {
  fetchPlayerRunHistory,
  getDataLeaderboardByPlayer,
  getMinecraftProfileName
} from '@/services/playerService.js'

const pageSize = 100
const route = useRoute()
const nickname = computed(() => String(route.params.id ?? ''))
const runs = ref([])
const playerHeaderData = ref({ nickname: nickname.value, lastRun: null })
const visibleCount = ref(pageSize)
const loading = ref(true)
const error = ref('')
const tableContainer = ref(null)
const pageScrollLockClass = 'table-page-scroll-locked'
const {
  activeRunDateTooltip,
  runDateTooltipElement,
  showRunDateTooltip,
  hideRunDateTooltip,
  updateRunDateTooltipPosition
} = useRunDateTooltip()
let latestRequest = 0

onMounted(() => {
  document.documentElement.classList.add(pageScrollLockClass)
})
onBeforeUnmount(() => {
  document.documentElement.classList.remove(pageScrollLockClass)
})

const splitColumns = [
  { key: 'nether', label: 'Nether' },
  { key: 'bastion', label: 'Bastion' },
  { key: 'fortress', label: 'Fortress' },
  { key: 'stronghold', label: 'Stronghold' },
  { key: 'end', label: 'End' },
  { key: 'elytra', label: 'Elytra' },
  { key: 'credits', label: 'Credits' },
  { key: 'finish', label: 'Completion' }
]

const visibleRuns = computed(() => runs.value.slice(0, visibleCount.value))

function handleTableScroll() {
  updateRunDateTooltipPosition()
  const container = tableContainer.value
  if (!container || visibleCount.value >= runs.value.length) return

  const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight
  if (distanceToBottom <= 48) {
    visibleCount.value = Math.min(visibleCount.value + pageSize, runs.value.length)
  }
}

watch(nickname, async playerName => {
  const request = ++latestRequest
  runs.value = []
  playerHeaderData.value = { nickname: playerName, lastRun: null }
  visibleCount.value = pageSize
  loading.value = true
  error.value = ''

  try {
    const profileRequest = getMinecraftProfileName(playerName).then(
      name => ({ name }),
      profileError => ({ error: profileError })
    )
    const leaderboardRequest = getDataLeaderboardByPlayer(playerName).then(
      leaderboard => ({ leaderboard }),
      leaderboardError => ({ error: leaderboardError })
    )
    const [history, profileResult, leaderboardResult] = await Promise.all([
      fetchPlayerRunHistory(playerName),
      profileRequest,
      leaderboardRequest
    ])
    if (request !== latestRequest) return
    runs.value = history
      .filter(run => Number.isFinite(Date.parse(run.insertTime)))
      .sort((left, right) => Date.parse(right.insertTime) - Date.parse(left.insertTime))
    const latestRun = runs.value[0]?.insertTime ?? null
    playerHeaderData.value = {
      nickname: 'name' in profileResult ? profileResult.name : playerName,
      lastRun: latestRun,
      ...('leaderboard' in leaderboardResult
        ? leaderboardResult.leaderboard
        : {})
    }
    if ('error' in profileResult) {
      console.error('Unable to load Minecraft profile:', profileResult.error)
    }
    if ('error' in leaderboardResult) {
      console.error('Unable to load leaderboard:', leaderboardResult.error)
    }
  } catch (historyError) {
    if (request !== latestRequest) return
    console.error('Unable to load Paceman run history:', historyError)
    error.value = 'Unable to load run history. Please try again later.'
  } finally {
    if (request === latestRequest) loading.value = false
  }
}, { immediate: true })

function formatSplitTime(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return ''

  const totalSeconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

</script>

<style scoped>
:global(html.table-page-scroll-locked) {
  overflow: hidden;
}
</style>

<template>
  <section class="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
    <header class="mx-auto mb-6 flex max-w-7xl flex-col justify-between gap-4 border-b border-white/10 pb-6 sm:flex-row sm:items-center">
      <div class="flex items-center gap-4">
        <router-link
          to="/"
          aria-label="Back to homepage"
          class="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-white/10 bg-[#151517] text-zinc-400 transition hover:border-white/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
        >
          <svg aria-hidden="true" class="h-5 w-5" viewBox="0 0 24 24" fill="none">
            <path d="M19 12H5m7 7-7-7 7-7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
          </svg>
        </router-link>
        <h1 class="text-2xl font-bold text-white sm:text-3xl">All Completions</h1>
      </div>
    </header>

    <div class="space-y-6">
      <div v-if="loading" class="mx-auto max-w-3xl border border-primarry bg-[#151517] px-5 py-4 text-sm text-zinc-300" role="status">
        LOADING COMPLETIONS...
      </div>
      <div v-else-if="error" class="mx-auto max-w-3xl border border-red-900/60 border-l-2 border-l-red-500 bg-[#151517] px-5 py-4 text-sm text-red-200" role="alert">
        {{ error }}
      </div>
      <template v-else>
        <div v-if="runs.length === 0" class="border border-white/10 bg-[#151517] px-5 py-4 text-sm text-zinc-400" role="status">
          No completions found.
        </div>
        <template v-else>
          <div
            ref="tableContainer"
            class="max-h-[70vh] overflow-auto border border-white/10 bg-[#151517]"
            role="region"
            aria-label="Completion history table. Scroll horizontally to see all split times."
            tabindex="0"
            @scroll.passive="handleTableScroll"
          >
            <table class="w-full min-w-[1000px] table-fixed border-collapse text-left text-sm">
              <thead class="sticky top-0 z-10 bg-[#1b1b1d] text-xs uppercase tracking-wide text-zinc-400">
                <tr>
                  <th scope="col" class="sticky left-0 z-20 w-44 border-b border-white/10 bg-[#1b1b1d] px-4 py-3 font-medium">Player</th>
                  <th scope="col" class="w-40 border-b border-white/10 px-4 py-3 font-medium">Date</th>
                  <th
                    v-for="split in splitColumns"
                    :key="split.key"
                    scope="col"
                    class="border-b border-white/10 px-4 py-3 text-center font-medium"
                  >
                    {{ split.label }}
                  </th>
                </tr>
              </thead>
              <tbody class="divide-y divide-white/5">
                <tr
                  v-for="(run, index) in runs"
                  :key="run.id ?? `${run.nickname}-${run.insertTime}-${index}`"
                  class="group transition-colors hover:bg-white/[0.03]"
                >
                  <td class="sticky left-0 z-[1] w-44 whitespace-nowrap bg-[#151517] px-4 py-3 transition-colors group-hover:bg-[#1c1c1e]">
                    <router-link
                      :to="{ name: 'PlayerStats', params: { id: run.nickname } }"
                      class="inline-flex items-center gap-3 text-zinc-300 transition hover:text-primarry"
                    >
                      <img
                        :src="getRunnerHeadUrl(run.nickname)"
                        alt=""
                        aria-hidden="true"
                        class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                      />
                      <span>{{ run.nickname }}</span>
                    </router-link>
                  </td>
                  <td class="w-44 whitespace-nowrap px-4 py-3 text-zinc-300">
                    <span class="inline-flex items-center gap-2">
                      <span
                        v-if="run.twitch"
                        role="img"
                        aria-label="Lived"
                        tabindex="0"
                        class="group/lived relative inline-block h-2 w-2 shrink-0 bg-primarry outline-none"
                      >
                        <span
                          role="tooltip"
                          class="pointer-events-none absolute bottom-full left-1/2 z-20 mb-2 -translate-x-1/2 whitespace-nowrap rounded border border-white/15 bg-[#101011] px-2 py-1 text-xs text-white opacity-0 shadow-lg transition-opacity group-hover/lived:opacity-100 group-focus-visible/lived:opacity-100"
                        >
                          Lived
                        </span>
                      </span>
                      <time :datetime="run.insertTime">{{ formatExactDate(run.insertTime) }}</time>
                    </span>
                  </td>
                  <td
                    v-for="split in splitColumns"
                    :key="split.key"
                    class="whitespace-nowrap px-4 py-3 text-center font-mono tabular-nums text-zinc-300"
                  >
                    {{ formatSplitTime(run[split.key]) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div class="flex justify-end">
            <span class="text-sm text-zinc-400" aria-live="polite">
              {{ runs.length }} of {{ totalRuns }} runs
            </span>
          </div>
          <div v-if="loadingMore" class="text-right text-sm text-zinc-400" role="status">
            Loading more runs...
          </div>
          <div v-else-if="loadMoreError" class="text-right text-sm text-red-200" role="alert">
            {{ loadMoreError }}
            <button
              type="button"
              class="ml-2 underline underline-offset-2"
              @click="loadNextPage"
            >
              Retry
            </button>
          </div>
        </template>
      </template>
    </div>
  </section>
</template>

<script setup>
import { onBeforeUnmount, onMounted, ref } from 'vue'
import { fetchGlobalCompletionsPage, getRunnerHeadUrl } from '@/services/playerService.js'

const pageScrollLockClass = 'table-page-scroll-locked'

const runs = ref([])
const totalRuns = ref(0)
const loading = ref(true)
const loadingMore = ref(false)
const error = ref('')
const loadMoreError = ref('')
const tableContainer = ref(null)
const nextCursor = ref(null)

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

onMounted(async () => {
  document.documentElement.classList.add(pageScrollLockClass)
  try {
    appendPage(await fetchGlobalCompletionsPage())
  } catch (loadError) {
    console.error('Unable to load global completions:', loadError)
    error.value = 'Unable to load completions. Please try again later.'
  } finally {
    loading.value = false
  }
})

function handleTableScroll() {
  const container = tableContainer.value
  if (!container || loadingMore.value || !nextCursor.value) return

  const distanceToBottom = container.scrollHeight - container.scrollTop - container.clientHeight
  if (distanceToBottom <= 48) {
    void loadNextPage()
  }
}

async function loadNextPage() {
  if (loadingMore.value || !nextCursor.value) return
  loadingMore.value = true
  loadMoreError.value = ''

  try {
    appendPage(await fetchGlobalCompletionsPage(nextCursor.value))
  } catch (loadError) {
    console.error('Unable to load more global completions:', loadError)
    loadMoreError.value = 'Unable to load more completions.'
  } finally {
    loadingMore.value = false
  }
}

function appendPage(page) {
  runs.value.push(...page.runs)
  if (page.total !== null) totalRuns.value = page.total
  nextCursor.value = page.nextCursor
}

function formatSplitTime(milliseconds) {
  if (!Number.isFinite(milliseconds) || milliseconds <= 0) return ''

  const totalSeconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours > 0) return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
  return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function formatExactDate(value) {
  return new Intl.DateTimeFormat('en-GB', {
    day: '2-digit',
    month: 'long',
    year: 'numeric'
  }).format(new Date(value))
}
</script>

<style scoped>
:global(html.table-page-scroll-locked) {
  overflow: hidden;
}
</style>

<template>
  <section class="mx-auto w-full max-w-7xl px-5 py-8 sm:px-8 lg:py-10">
    <header class="mb-6 flex flex-col gap-5 border-b border-white/10 pb-6 sm:flex-row sm:items-end sm:justify-between">
      <div>
        <h1 class="text-2xl font-bold text-white sm:text-3xl">GLOBAL STATISTICS</h1>
      </div>
      <div class="flex flex-wrap items-center gap-3">
        <div class="flex items-center gap-3">
          <div class="relative">
            <select
              id="stats-category"
              v-model="selectedCategory"comm
              class="h-10 appearance-none border border-white/15 bg-[#151517] px-3 pr-9 text-sm text-white outline-none transition hover:border-primarry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
            >
              <option value="avg">Average</option>
              <option value="fastest">Fastest</option>
              <option value="count">Counter</option>
              <option value="conversion">Conversion</option>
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
        <div class="flex items-center gap-3">
          <div class="relative">
            <select
              id="stats-period"
              :value="selectedDays"
              class="h-10 appearance-none border border-white/15 bg-[#151517] px-3 pr-9 text-sm text-white outline-none transition hover:border-primarry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry disabled:opacity-50"
              :disabled="loading"
              @change="selectPeriod(Number($event.target.value))"
            >
              <option v-for="period in periods" :key="period.days" :value="period.days">
                {{ period.label }}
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
        <button
          type="button"
          class="h-10 border border-white/15 bg-[#151517] px-3 text-sm text-white outline-none transition hover:border-primarry focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
          :aria-pressed="showSampleSizes"
          @click="showSampleSizes = !showSampleSizes"
        >
          <span :class="showSampleSizes ? 'text-white' : 'text-zinc-500'">Sample sizes</span>
        </button>
      </div>
    </header>

    <div v-if="loading" class="border border-primarry bg-[#151517] px-5 py-4 text-sm text-zinc-300" role="status">
      Loading global statistics...
    </div>
    <div v-else-if="error" class="border border-red-900/60 border-l-2 border-l-red-500 bg-[#151517] px-5 py-4 text-sm text-red-200" role="alert">
      {{ error }}
    </div>
    <div v-else class="grid min-w-0 gap-4 sm:grid-cols-2 xl:grid-cols-3">
      <article
        v-for="card in visibleLeaderboards"
        :key="card.key"
        class="min-w-0 border border-white/10 bg-[#151517] px-4 pb-3 pt-4 sm:px-5"
      >
        <div class="mb-3 border-b border-white/10 pb-3">
          <h2 class="text-sm font-semibold text-zinc-100">{{ card.title }}</h2>
        </div>
        <div v-if="card.entries.length" class="relative">
          <div
            :ref="element => updateScrollHint(card.key, element)"
            class="max-h-[22.5rem] overflow-auto overscroll-contain scrollbar-hidden"
            role="region"
            :aria-label="`${card.title} leaderboard`"
            tabindex="0"
            @scroll="updateScrollHint(card.key, $event.currentTarget)"
          >
            <table class="w-full min-w-[16rem] text-left text-sm">
              <tbody class="divide-y divide-white/[0.07]">
                <tr
                  v-for="(entry, index) in card.entries"
                  :key="entry.nickname.toLowerCase()"
                  class="text-zinc-300 transition-colors hover:bg-white/[0.04]"
                >
                  <td class="py-1.5 pr-2 font-semibold text-primarry">{{ index + 1 }}</td>
                  <td class="py-1.5">
                    <router-link
                      :to="{ name: 'PlayerStats', params: { id: entry.nickname } }"
                      class="flex min-w-0 items-center gap-2 text-white hover:text-primarry focus-visible:outline-2 focus-visible:outline-primarry"
                    >
                      <img
                        :src="getRunnerHeadUrl(entry.nickname)"
                        :alt="`${entry.nickname} runner head`"
                        class="h-6 w-6 shrink-0 border border-white/10 object-cover"
                        loading="lazy"
                      />
                      <span class="truncate">{{ entry.nickname }}</span>
                    </router-link>
                  </td>
                  <td class="whitespace-nowrap py-1.5 text-right font-medium tabular-nums text-primarry">
                    {{ formatEntryValue(card.metric, entry.value) }}
                  </td>
                  <td v-if="showSampleSizes && card.metric !== 'count'" class="py-1.5 pl-3 text-right tabular-nums text-zinc-500">
                    {{ formatSampleSize(card.metric, entry) }}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
          <div
            v-if="scrollHints[card.key]"
            class="pointer-events-none absolute inset-x-0 bottom-0 flex justify-end bg-gradient-to-t from-[#151517] via-[#151517]/90 to-transparent px-2 pb-1 pt-4 text-[10px] text-zinc-400"
            aria-hidden="true"
          >
            ↓
          </div>
        </div>
      </article>
    </div>
  </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { fetchGlobalStatsSnapshot, getGlobalStatsLeaderboards, getRunnerHeadUrl } from '@/services/playerService.js'

const periods = [
  { days: 1, label: '24 hours' },
  { days: 7, label: '7 days' },
  { days: 30, label: '30 days' },
  { days: 9999, label: 'All time' }
]
const selectedDays = ref(1)
const selectedCategory = ref('avg')
const leaderboards = ref([])
const visibleLeaderboards = computed(() => {
  const metric = selectedCategory.value === 'avg' ? 'average' : selectedCategory.value
  return leaderboards.value.filter(card => card.metric === metric)
})
const loading = ref(true)
const error = ref('')
const showSampleSizes = ref(false)
const scrollHints = ref({})
const leaderboardCache = new Map()
let latestRequest = 0

function updateScrollHint(key, element) {
  if (!element) return
  const hasMore = element.scrollTop + element.clientHeight < element.scrollHeight - 1
  if (scrollHints.value[key] !== hasMore) {
    scrollHints.value = { ...scrollHints.value, [key]: hasMore }
  }
}

function formatCount(value) {
  return new Intl.NumberFormat().format(value)
}

function formatTime(milliseconds) {
  const tenths = Math.floor(milliseconds / 100)
  const seconds = Math.floor(tenths / 10)
  const tenth = tenths % 10
  const minutes = Math.floor(seconds / 60)
  const remainingSeconds = String(seconds % 60).padStart(2, '0')
  if (minutes >= 60) {
    const hours = Math.floor(minutes / 60)
    const remainingMinutes = String(minutes % 60).padStart(2, '0')
    return `${hours}:${remainingMinutes}:${remainingSeconds}.${tenth}`
  }
  return `${minutes}:${remainingSeconds}.${tenth}`
}

function formatEntryValue(metric, value) {
  if (metric === 'count') return formatCount(value)
  if (metric === 'conversion') return `${value.toFixed(1)}%`
  return formatTime(value)
}

function formatSampleSize(metric, entry) {
  if (metric === 'conversion') {
    return `${formatCount(entry.sampleSize)} / ${formatCount(entry.baseSampleSize)}`
  }
  return formatCount(entry.sampleSize)
}

async function loadPeriod(days) {
  const request = ++latestRequest
  selectedDays.value = days
  error.value = ''
  if (leaderboardCache.has(days)) {
    leaderboards.value = leaderboardCache.get(days)
    loading.value = false
    return
  }
  loading.value = true
  try {
    const snapshot = await fetchGlobalStatsSnapshot(days)
    const result = getGlobalStatsLeaderboards(snapshot.players)
    leaderboardCache.set(days, result)
    if (request === latestRequest) leaderboards.value = result
  } catch (loadError) {
    console.error('Unable to load global statistics:', loadError)
    if (request === latestRequest) error.value = 'Unable to load global statistics.'
  } finally {
    if (request === latestRequest) loading.value = false
  }
}

function selectPeriod(days) {
  if (days !== selectedDays.value && !loading.value) void loadPeriod(days)
}

onMounted(() => loadPeriod(selectedDays.value))
</script>

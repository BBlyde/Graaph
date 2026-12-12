<template>
  <div ref="containerRef" class="relative w-full min-w-0 overflow-x-clip overflow-y-visible">
    <ul class="flex w-max gap-x-12 whitespace-nowrap text-sm text-zinc-300">
      <li
        v-for="(run, index) in visibleRuns"
        :key="`${run.insertTime}-${index}`"
        class="group relative flex flex-col tabular-nums outline-none"
        tabindex="0"
        :aria-label="`${formatRelativeTime(run.insertTime)}, ${formatExactDate(run.insertTime)}`"
      >
        <span>{{ formatRelativeTime(run.insertTime) }} :</span>
        <span v-if="run.lastSplit">
          <span class="text-primarry">{{ formatTime(run.lastSplit.time) }}</span>
          &nbsp;
          <span :style="{ color: run.lastSplit.color }">{{ run.lastSplit.label }}</span>
        </span>
        <span
          class="pointer-events-none invisible absolute bottom-full left-1/2 z-30 mb-2 -translate-x-1/2 border border-white/15 bg-[#101011] px-3 py-2 text-xs text-zinc-200 shadow-lg group-hover:visible group-focus:visible"
          role="tooltip"
        >
          {{ formatTooltipDate(run.insertTime) }}
        </span>
      </li>
    </ul>
    <ul
      ref="measureListRef"
      class="invisible pointer-events-none fixed left-0 top-0 flex w-max gap-x-12 whitespace-nowrap text-sm text-zinc-300"
      aria-hidden="true"
    >
      <li
        v-for="(run, index) in displayRuns"
        :key="`${run.insertTime}-${index}`"
        class="group relative flex flex-col tabular-nums outline-none"
      >
        <span>{{ formatRelativeTime(run.insertTime) }} :</span>
        <span v-if="run.lastSplit">
          <span class="text-primarry">{{ formatTime(run.lastSplit.time) }}</span>
          &nbsp;
          <span :style="{ color: run.lastSplit.color }">{{ run.lastSplit.label }}</span>
        </span>
      </li>
    </ul>
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { getSplitColor } from '@/utils/splitColors.js'

const props = defineProps({
  runs: {
    type: Array,
    required: true
  }
})

const containerRef = ref(null)
const measureListRef = ref(null)
const visibleCount = ref(0)
const visibleRuns = computed(() => displayRuns.value.slice(0, visibleCount.value))
let resizeObserver

const splitOrder = [
  { key: 'finish', label: 'COMPLETION' },
  { key: 'credits', label: 'Credits' },
  { key: 'elytra', label: 'Elytra' },
  { key: 'end', label: 'End' }
]
const splitColors = Object.fromEntries(splitOrder.map(({ key }) => [key, getSplitColor(key)]))

const displayRuns = computed(() => props.runs.map(run => {
  const split = splitOrder.find(({ key }) =>
    Number.isFinite(run?.[key]) && run[key] > 0
  )

  return {
    ...run,
    lastSplit: split ? { label: split.label, color: splitColors[split.key], time: run[split.key] } : null
  }
}))

function updateVisibleCount() {
  const container = containerRef.value
  const measureList = measureListRef.value
  if (!container || !measureList) return

  const availableWidth = container.clientWidth
  const gap = Number.parseFloat(getComputedStyle(measureList).columnGap) || 0
  let usedWidth = 0
  let count = 0

  for (const item of measureList.children) {
    const itemWidth = item.getBoundingClientRect().width
    const nextWidth = usedWidth + (count ? gap : 0) + itemWidth
    if (nextWidth > availableWidth) break
    usedWidth = nextWidth
    count++
  }

  visibleCount.value = count
}

onMounted(() => {
  resizeObserver = new ResizeObserver(updateVisibleCount)
  if (containerRef.value) resizeObserver.observe(containerRef.value)
  if (measureListRef.value) resizeObserver.observe(measureListRef.value)
  updateVisibleCount()
})

onBeforeUnmount(() => resizeObserver?.disconnect())

watch(displayRuns, () => nextTick(updateVisibleCount), { flush: 'post' })

function formatTime(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours === 0) return `${minutes}:${String(seconds).padStart(2, '0')}`
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

function formatRelativeTime(value) {
  const minutesAgo = Math.floor((Date.now() - Date.parse(value)) / 60_000)
  if (minutesAgo < 60) return `${Math.max(1, minutesAgo)}m ago`
  if (minutesAgo < 24 * 60) return `${Math.floor(minutesAgo / 60)}h ago`

  const daysAgo = Math.floor(minutesAgo / (24 * 60))
  return `${daysAgo} day${daysAgo === 1 ? '' : 's'} ago`
}

function formatExactDate(value) {
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(value))
}

function formatTooltipDate(value) {
  return new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC'
  }).format(new Date(value))
}
</script>

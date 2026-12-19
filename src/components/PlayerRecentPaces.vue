<template>
  <div ref="containerRef" class="relative w-full min-w-0 overflow-x-clip overflow-y-visible">
    <ul class="flex w-max gap-x-12 whitespace-nowrap text-sm text-zinc-300">
      <li
        v-for="(run, index) in visibleRuns"
        :key="`${run.insertTime}-${index}`"
        class="relative flex flex-col tabular-nums outline-none"
      >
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
          />
          <span
            :aria-label="`${formatRelativeRunDate(run.insertTime)}, ${formatRunTooltipDate(run.insertTime)}`"
            tabindex="0"
            @mouseenter="showRunDateTooltip(run.insertTime, $event)"
            @mouseleave="hideRunDateTooltip"
            @focus="showRunDateTooltip(run.insertTime, $event)"
            @blur="hideRunDateTooltip"
          >
            {{ formatRelativeRunDate(run.insertTime) }} :
          </span>
        </span>
        <span v-if="run.lastSplit">
          <span class="text-primarry">{{ formatTime(run.lastSplit.time) }}</span>
          &nbsp;
          <span :style="{ color: run.lastSplit.color }">{{ run.lastSplit.label }}</span>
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
        <span class="inline-flex items-center gap-2">
          <span
            v-if="run.twitch"
            aria-hidden="true"
            class="inline-block h-2 w-2 shrink-0 bg-primarry"
          />
          <span>{{ formatRelativeRunDate(run.insertTime) }} :</span>
        </span>
        <span v-if="run.lastSplit">
          <span class="text-primarry">{{ formatTime(run.lastSplit.time) }}</span>
          &nbsp;
          <span :style="{ color: run.lastSplit.color }">{{ run.lastSplit.label }}</span>
        </span>
      </li>
    </ul>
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
  </div>
</template>

<script setup>
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import {
  formatRelativeRunDate,
  formatRunTooltipDate,
  useRunDateTooltip
} from '@/composables/useRunDateTooltip.js'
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
const {
  activeRunDateTooltip,
  runDateTooltipElement,
  showRunDateTooltip,
  hideRunDateTooltip
} = useRunDateTooltip()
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

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
})

watch(displayRuns, () => nextTick(updateVisibleCount), { flush: 'post' })

function formatTime(milliseconds) {
  const totalSeconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  if (hours === 0) return `${minutes}:${String(seconds).padStart(2, '0')}`
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

</script>

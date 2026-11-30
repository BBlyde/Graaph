<template>
  <div class="font-primary">
    <div ref="scrollContainer" class="heatmap-scroll overflow-x-auto overscroll-x-contain pb-2 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry" role="region" aria-label="Daily Nether entries from September 2024 to the current week" tabindex="0">
      <section class="w-max px-3 py-2">
        <div class="mb-2 flex justify-center">
          <div class="sticky left-0 z-10 w-8 shrink-0 bg-[#151517]" aria-hidden="true"></div>
          <div class="grid w-max shrink-0 gap-x-[5px]" :style="getWeekGridStyle(weeks.length)" aria-hidden="true">
            <span
              v-for="(week, index) in weeks"
              :key="index"
              class="h-4 min-w-0 whitespace-nowrap text-xs text-[#71717a]"
            >
              {{ week.month }}
            </span>
          </div>
        </div>
        <div class="flex justify-center">
          <div class="sticky left-0 z-10 grid w-8 shrink-0 grid-rows-7 gap-y-[5px] bg-[#151517] text-xs text-[#a1a1aa]" aria-hidden="true">
            <span>Mon</span>
            <span>Tue</span>
            <span>Wed</span>
            <span>Thu</span>
            <span>Fri</span>
            <span>Sat</span>
            <span>Sun</span>
          </div>
          <div class="grid w-max shrink-0 gap-x-[5px]" :style="getWeekGridStyle(weeks.length)">
            <div v-for="(week, weekIndex) in weeks" :key="weekIndex" class="grid w-[14px] shrink-0 grid-rows-7 gap-y-[5px]">
              <span
                v-for="cell in week.days"
                :key="cell.date"
                class="aspect-square h-auto w-full max-w-[14px] rounded-[2px] outline outline-1 outline-white/5"
                :style="{ backgroundColor: cell.color }"
                :aria-label="cell.label"
                role="img"
                @mouseenter="showTooltip($event, cell)"
                @mouseleave="tooltip = null"
              ></span>
            </div>
          </div>
        </div>
      </section>
    </div>
    <p class="mt-1 text-right text-[10px] text-zinc-500 sm:hidden">Swipe horizontally to explore the timeline</p>
    <div
      class="mt-6 flex items-center justify-center gap-1.5 text-xs text-zinc-500"
      role="img"
      aria-label="Entry count intensity from less to more"
    >
      <span>Less</span>
      <span
        v-for="color in colors"
        :key="color"
        class="h-3 w-3 rounded-[2px] outline outline-1 outline-white/5"
        :style="{ backgroundColor: color }"
        aria-hidden="true"
      ></span>
      <span>More</span>
    </div>
    <div
      v-if="tooltip"
      class="pointer-events-none fixed z-[100] rounded border border-white/15 bg-[#09090b] px-2.5 py-1.5 text-xs text-zinc-100 shadow-xl"
      :style="{
        left: `${tooltip.left}px`,
        top: `${tooltip.top}px`,
        transform: 'translateY(-50%)'
      }"
      role="tooltip"
      aria-hidden="true"
    >
      <div><span class="font-semibold text-[#27AE60]">{{ tooltip.count }}</span> nether {{ tooltip.entryLabel }}</div>
      <div class="mt-0.5 text-zinc-400">{{ tooltip.date }}</div>
    </div>
  </div>
</template>

<script setup>
import { computed, nextTick, onMounted, ref } from 'vue'

const props = defineProps({
  runs: {
    type: Array,
    required: true
  }
})

const DAY_MS = 24 * 60 * 60 * 1000
const colors = ['#161b22', '#0e4429', '#006d32', '#26a641', '#39d353']
const tooltip = ref(null)
const scrollContainer = ref(null)
const firstDate = new Date(Date.UTC(2024, 8, 1))

const today = new Date()
today.setUTCHours(0, 0, 0, 0)
const todayKey = today.toISOString().slice(0, 10)
const gridStart = computed(() => {
  const start = new Date(firstDate)
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7))
  return start
})

const dailyCounts = computed(() => {
  const counts = new Map()
  const firstDateKey = firstDate.toISOString().slice(0, 10)

  for (const run of props.runs) {
    const timestamp = Date.parse(run?.insertTime)
    if (!Number.isFinite(timestamp)) continue
    const date = new Date(timestamp).toISOString().slice(0, 10)
    if (date < firstDateKey || date > todayKey) continue
    counts.set(date, (counts.get(date) || 0) + 1)
  }
  return counts
})

const weeks = computed(() => {
  const maxCount = Math.max(0, ...dailyCounts.value.values())
  const result = []

  for (let weekStart = new Date(gridStart.value); weekStart <= today; weekStart.setUTCDate(weekStart.getUTCDate() + 7)) {
    const days = []
    let month = ''

    for (let dayIndex = 0; dayIndex < 7; dayIndex++) {
      const date = new Date(weekStart.getTime() + dayIndex * DAY_MS)
      const key = date.toISOString().slice(0, 10)
      const inRange = date >= firstDate
      const isAvailable = inRange && date <= today
      const count = isAvailable ? dailyCounts.value.get(key) || 0 : 0
      const level = count ? Math.min(4, Math.ceil((count / maxCount) * 4)) : 0
      const formattedDate = new Intl.DateTimeFormat('en', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        timeZone: 'UTC'
      }).format(date)

      const isFirstVisibleMonth = date.getUTCFullYear() === 2024 && date.getUTCMonth() === 8
      if (inRange && date.getUTCDate() === 1 && (date.getUTCMonth() % 3 === 0 || isFirstVisibleMonth)) {
        month = date.getUTCMonth() === 0
          ? String(date.getUTCFullYear())
          : new Intl.DateTimeFormat('en', { month: 'short', timeZone: 'UTC' }).format(date)
      }

      days.push({
        date: key,
        color: colors[level],
        label: isAvailable
          ? `${count} nether ${count === 1 ? 'entry' : 'entries'}, ${formattedDate}`
          : '',
        count,
        entryLabel: count === 1 ? 'entry' : 'entries',
        formattedDate
      })
    }

    result.push({ month, days })
  }

  return result
})

onMounted(async () => {
  await nextTick()
  if (scrollContainer.value) {
    scrollContainer.value.scrollLeft = scrollContainer.value.scrollWidth
  }
})

function getWeekGridStyle(weekCount) {
  return {
    gridTemplateColumns: `repeat(${weekCount}, 14px)`,
    width: `${weekCount * 14 + (weekCount - 1) * 5}px`
  }
}

function showTooltip(event, cell) {
  if (!cell.label) return

  const bounds = event.currentTarget.getBoundingClientRect()
  tooltip.value = {
    count: cell.count,
    entryLabel: cell.entryLabel,
    date: cell.formattedDate,
    left: bounds.right,
    top: bounds.top + bounds.height / 2
  }
}
</script>

<style scoped>
.heatmap-scroll {
  scrollbar-color: #52525b #18181b;
  scrollbar-width: thin;
  scroll-behavior: smooth;
}

.heatmap-scroll::-webkit-scrollbar {
  height: 10px;
}

.heatmap-scroll::-webkit-scrollbar-track {
  background: #18181b;
}

.heatmap-scroll::-webkit-scrollbar-thumb {
  background: #52525b;
  border: 2px solid #18181b;
  border-radius: 9999px;
}

.heatmap-scroll::-webkit-scrollbar-thumb:hover {
  background: #71717a;
}
</style>

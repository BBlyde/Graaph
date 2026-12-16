<template>
  <div
    class="flex min-w-0 items-center"
    :class="[compact ? 'gap-2 sm:gap-4' : 'gap-4', reverseLayout ? 'flex-row-reverse' : '']"
  >
    <router-link
      v-if="showBackButton"
      :to="props.backTo"
      :aria-label="props.backLabel"
      class="inline-flex h-10 w-10 shrink-0 items-center justify-center border border-white/10 bg-[#151517] text-zinc-400 transition hover:border-white/20 hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
    >
      <svg aria-hidden="true" class="h-5 w-5" viewBox="0 0 24 24" fill="none">
        <path d="M19 12H5m7 7-7-7 7-7" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
      </svg>
    </router-link>
    <img
      :src="runnerHeadUrl"
      :alt="`${props.advancedData.nickname} runner head`"
      :class="compact ? 'h-9 w-9 sm:h-14 sm:w-14' : 'h-12 w-12 sm:h-14 sm:w-14'"
      class="shrink-0 border border-white/20 object-cover"
    />
    <div class="min-w-0">
      <h1
        class="flex min-w-0 items-baseline gap-2 font-semibold tracking-tight"
        :class="[
          compact ? 'text-xl sm:text-4xl' : 'text-3xl sm:text-4xl',
          reverseLayout ? 'flex-row-reverse' : '',
          invertNameAndRankColors ? 'text-primarry' : 'text-white'
        ]"
      >
        <router-link
          v-if="linkName"
          :to="{ name: 'PlayerStats', params: { id: props.advancedData.nickname } }"
          class="min-w-0 truncate rounded-sm outline-none transition-opacity hover:opacity-80 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry"
        >
          {{ props.advancedData.nickname }}
        </router-link>
        <span v-else class="min-w-0 truncate">{{ props.advancedData.nickname }}</span>
        <span
          v-if="rankLabel || reserveRankSpace"
          class="group relative shrink-0"
          :class="hideRankOnMobile ? 'hidden sm:inline-flex' : 'inline-flex'"
        >
          <span
            :aria-describedby="completionTime ? completionTimeTooltipId : undefined"
            :tabindex="completionTime ? 0 : undefined"
            class="font-medium text-zinc-400 outline-none focus-visible:outline-2 focus-visible:outline-primarry"
            :class="[compact ? 'text-base sm:text-2xl' : 'text-xl sm:text-2xl', !rankLabel ? 'invisible' : '']"
            :style="{ color: invertNameAndRankColors ? '#f4f4f5' : 'var(--color-primarry)' }"
          >
            {{ rankLabel ?? '#88' }}
          </span>
          <span
            v-if="rankLabel && completionTime"
            :id="completionTimeTooltipId"
            class="completion-time-tooltip pointer-events-none invisible absolute left-full top-1/2 z-20 ml-2 w-max -translate-y-1/2 border border-white/15 bg-[#101011] px-3 py-2 text-center text-xs font-medium text-zinc-200 shadow-lg group-hover:visible group-focus-within:visible"
            :class="hideCompletionTimeTooltipOnMobile ? 'hidden sm:block' : ''"
            role="tooltip"
          >
            PB :<span class="ml-1" style="color: var(--color-primarry)">{{ completionTime }}</span>
          </span>
        </span>
      </h1>
      <p
        v-if="showLastRun"
        class="mt-1 text-xs text-zinc-500"
        :class="hideLastRunOnMobile ? 'hidden sm:block' : ''"
      >
        <span class="font-medium text-zinc-400">Last run : </span>
        <time v-if="lastRun" :datetime="lastRun.toISOString()">{{ relativeLastRun }}</time>
        <span v-else>not available</span>
      </p>
    </div>
  </div>
</template>

<script setup>
import { computed, useId } from 'vue'
import { getRunnerHeadUrl } from '@/services/playerService.js'
import { formatRelativeDaysAgo } from '@/composables/useRunDateTooltip.js'

const props = defineProps({
  advancedData: {
    type: Object,
    required: true
  },
  backTo: {
    type: [String, Object],
    default: () => ({ name: 'PlayerHome' })
  },
  backLabel: {
    type: String,
    default: 'Back to player search'
  },
  showBackButton: {
    type: Boolean,
    default: true
  },
  showLastRun: {
    type: Boolean,
    default: true
  },
  compact: {
    type: Boolean,
    default: false
  },
  hideLastRunOnMobile: {
    type: Boolean,
    default: false
  },
  hideCompletionTimeTooltipOnMobile: {
    type: Boolean,
    default: false
  },
  hideRankOnMobile: {
    type: Boolean,
    default: false
  },
  reverseLayout: {
    type: Boolean,
    default: false
  },
  invertNameAndRankColors: {
    type: Boolean,
    default: false
  },
  linkName: {
    type: Boolean,
    default: false
  },
  reserveRankSpace: {
    type: Boolean,
    default: false
  }
})

const runnerHeadUrl = computed(() => getRunnerHeadUrl(props.advancedData.nickname))
const completionTime = computed(() => props.advancedData.completionTime)
const lastRun = computed(() => {
  const value = props.advancedData.lastRun
  if (typeof value !== 'string') return null
  const date = new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
})
const relativeLastRun = computed(() => {
  const now = new Date()
  const todayLocal = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate())
  const lastRunLocal = Date.UTC(
    lastRun.value.getFullYear(),
    lastRun.value.getMonth(),
    lastRun.value.getDate()
  )
  const daysAgo = Math.floor((todayLocal - lastRunLocal) / 86400000)
  if (daysAgo <= 0) return 'Today'
  return formatRelativeDaysAgo(daysAgo)
})
const completionTimeTooltipId = useId()

const rankLabel = computed(() => {
  if (props.advancedData.place === undefined) return null
  if (props.advancedData.place === null) return 'UNRANKED'
  return `#${props.advancedData.place}`
})
</script>

<style scoped>
@media (max-width: 639px) {
  .completion-time-tooltip {
    left: auto;
    right: 0;
    margin-left: 0;
  }
}
</style>

<template>
  <div>
    <div v-if="loading" class="flex h-72 items-center justify-center text-sm text-zinc-400" role="status">
      {{ props.loadingMessage }}
    </div>
    <p v-else-if="error" class="flex h-72 items-center justify-center text-sm text-red-200" role="alert">
      Unable to load the progression sheet.
    </p>
    <div v-else>
      <div class="relative h-72 sm:h-96">
      <p v-if="!allRecords.length && props.emptyMessage" class="pointer-events-none absolute inset-0 z-10 flex items-center justify-center text-sm text-zinc-500">
        {{ props.emptyMessage }}
      </p>
      <div
        v-if="activeInterval"
        class="absolute inset-0 pointer-events-none"
        :style="{
          background: `linear-gradient(90deg, transparent ${activeInterval.left}px, rgba(255,255,255,0.08) ${activeInterval.left}px, rgba(255,255,255,0.08) ${activeInterval.right}px, transparent ${activeInterval.right}px)`
        }"
      />
      <Line :data="chartData" :options="chartOptions" :plugins="[hoverHighlightPlugin]" />
      <div
        v-if="tooltip"
        class="pointer-events-none absolute z-10 w-max whitespace-nowrap rounded border border-white/15 bg-[#101011] px-3 py-2 text-xs text-white shadow-lg"
        :style="{
          left: `${tooltip.x}px`,
          top: `${tooltip.y}px`,
          transform: `translate(${tooltip.alignRight ? '-100%' : '0'}, ${tooltip.alignBottom ? '-100%' : '0'})`
        }"
        role="tooltip"
      >
        <div
          class="-mx-3 mb-1 border-b border-white/15 px-3 pb-1 font-semibold"
          :class="props.recordLabel === 'WR' ? 'flex items-center gap-2' : ''"
        >
          <img
            v-if="props.recordLabel === 'WR'"
            :src="getRunnerHeadUrl(tooltip.runner)"
            alt=""
            aria-hidden="true"
            class="h-5 w-5 shrink-0 border border-white/10 object-cover"
          />
          <span>{{ tooltip.title }}</span>
        </div>
        <div><span class="text-[#27AE60]">{{ tooltip.time }}</span></div>
        <div>{{ tooltip.date }}</div>
        <div>
          <template v-if="tooltip.isCurrent"><span class="text-[#27AE60]">{{ tooltip.days }}</span> days ago</template>
          <template v-else-if="tooltip.days !== null">Stood for <span class="text-[#27AE60]">{{ tooltip.days }}</span> days</template>
        </div>
      </div>
      </div>
      <div v-if="comparisonRecords" class="flex flex-wrap justify-center gap-x-5 gap-y-2 pt-2 text-xs text-zinc-400">
        <span class="inline-flex items-center gap-2">
          <span class="h-0.5 w-4 bg-slate-300" aria-hidden="true"></span>
          {{ nickname }}
        </span>
        <span class="inline-flex items-center gap-2">
          <span class="h-0.5 w-4 bg-primarry" aria-hidden="true"></span>
          {{ comparisonNickname }}
        </span>
      </div>
    </div>
  </div>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { Line } from 'vue-chartjs'
import { getRunnerHeadUrl } from '@/services/playerService.js'
import {
  Chart as ChartJS,
  LineController,
  LineElement,
  PointElement,
  LinearScale
} from 'chart.js'

ChartJS.register(LineController, LineElement, PointElement, LinearScale)

const props = defineProps({
  records: {
    type: Array,
    required: true
  },
  comparisonRecords: {
    type: Array,
    default: null
  },
  nickname: {
    type: String,
    default: ''
  },
  comparisonNickname: {
    type: String,
    default: ''
  },
  loading: {
    type: Boolean,
    default: false
  },
  error: {
    type: Boolean,
    default: false
  },
  recordLabel: {
    type: String,
    default: 'PB'
  },
  loadingMessage: {
    type: String,
    default: 'Loading run history...'
  },
  emptyMessage: {
    type: String,
    default: 'No run history'
  }
})

const activeInterval = ref(null)
const hovered = ref(null)
const runnerHeadImages = ref([])
let imageLoadGeneration = 0

watch(
  () => [props.records, props.comparisonRecords, props.recordLabel, props.nickname, props.comparisonNickname],
  ([records, comparisonRecords, recordLabel, nickname, comparisonNickname]) => {
    const generation = ++imageLoadGeneration
    if (recordLabel !== 'WR' && !comparisonRecords && !nickname) {
      runnerHeadImages.value = []
      return
    }

    const series = comparisonRecords
      ? [
          { records, nickname },
          { records: comparisonRecords, nickname: comparisonNickname }
        ]
      : [{ records, nickname }]
    const markers = series.map(player => player.records.map(() => null))
    runnerHeadImages.value = markers
    const destinationsByRunner = new Map()
    series.forEach((player, seriesIndex) => {
      player.records.forEach((record, index) => {
        const runner = recordLabel === 'WR' ? record.runner : player.nickname
        if (!runner) return
        if (!destinationsByRunner.has(runner)) destinationsByRunner.set(runner, [])
        destinationsByRunner.get(runner).push({ seriesIndex, index })
      })
    })

    destinationsByRunner.forEach((destinations, runner) => {
      const image = new Image()
      image.onload = () => {
        if (generation !== imageLoadGeneration) return

        const marker = document.createElement('canvas')
        marker.width = 12
        marker.height = 12
        const context = marker.getContext('2d')
        if (!context) return

        context.drawImage(image, 0, 0, marker.width, marker.height)
        const nextMarkers = runnerHeadImages.value.map(playerMarkers => [...playerMarkers])
        destinations.forEach(({ seriesIndex, index }) => {
          nextMarkers[seriesIndex][index] = marker
        })
        runnerHeadImages.value = nextMarkers
      }
      image.src = getRunnerHeadUrl(runner)
    })
  },
  { immediate: true }
)

const formatDuration = milliseconds => {
  const totalSeconds = Math.floor(milliseconds / 1000)
  const hours = Math.floor(totalSeconds / 3600)
  const minutes = Math.floor((totalSeconds % 3600) / 60)
  const seconds = totalSeconds % 60
  return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

const tooltip = computed(() => {
  if (!hovered.value) return null
  const { index } = hovered.value
  const records = hovered.value.playerIndex === 1 ? props.comparisonRecords ?? [] : props.records
  const record = records[index]
  if (!record) return null

  const recordsByTime = [...records].sort((a, b) => a.time - b.time)
  const isCurrent = record.time === recordsByTime[0].time
  const nextPB = records.slice(index + 1).find(next => next.time < record.time)
  const end = isCurrent ? Date.now() : nextPB?.timestamp
  const recordNumber = recordsByTime.findIndex(item => item.time === record.time)
  const baseTitle = props.recordLabel === 'WR'
    ? `${record.runner} ${isCurrent ? 'WR' : `FWR #${recordNumber}`}`
    : isCurrent
      ? `Current ${props.recordLabel}`
      : `Former ${props.recordLabel} #${recordNumber}`
  const playerName = hovered.value.playerIndex === 1
    ? props.comparisonNickname
    : props.nickname
  const title = props.comparisonRecords
    ? `${playerName} - ${baseTitle}`
    : baseTitle

  return {
    ...hovered.value,
    title,
    runner: record.runner ?? playerName,
    time: formatDuration(record.time),
    date: new Date(record.timestamp).toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      year: 'numeric',
      timeZone: 'UTC'
    }),
    isCurrent,
    days: end == null ? null : Math.floor((end - record.timestamp) / (1000 * 60 * 60 * 24))
  }
})

const allRecords = computed(() => props.comparisonRecords
  ? [...props.records, ...props.comparisonRecords]
  : props.records
)
const chartData = computed(() => {
  const isWorldRecord = props.recordLabel === 'WR'
  const pointImages = runnerHeadImages.value
  const series = props.comparisonRecords
    ? [
      { records: props.records, nickname: props.nickname, color: '#f4f4f5' },
      { records: props.comparisonRecords, nickname: props.comparisonNickname, color: '#27AE60' }
      ]
    : [{ records: props.records, nickname: props.nickname, color: '#cbd5e1' }]
  return {
    labels: [],
    datasets: series.map(player => {
      const points = player.records.map(record => ({ x: record.timestamp, y: record.time }))
      const lastRecord = points[points.length - 1]
      if (lastRecord && lastRecord.x < Date.now()) {
        points.push({ x: Date.now(), y: lastRecord.y })
      }

      return {
        label: player.nickname,
        data: points,
        borderColor: player.color,
        backgroundColor: '#27AE60',
        pointBackgroundColor: props.comparisonRecords ? player.color : '#27AE60',
        borderWidth: 2,
        pointRadius: context => context.dataIndex < player.records.length
          ? isWorldRecord ? 4 : 6
          : 0,
        pointHoverRadius: context => context.dataIndex < player.records.length
          ? isWorldRecord ? 5 : 8
          : 0,
        pointBorderColor: '#151517',
        pointBorderWidth: 2,
        pointStyle: context => {
          if (!isWorldRecord && !props.comparisonRecords && !props.nickname) return 'rect'
          return pointImages[context.datasetIndex]?.[context.dataIndex] ?? 'rect'
        },
        stepped: 'before',
        tension: 0
      }
    })
  }
})

const chartOptions = computed(() => {
  const times = allRecords.value.map(record => record.time)
  const timestamps = allRecords.value.map(record => record.timestamp).filter(Number.isFinite)
  const hour = 60 * 60 * 1000
  const hasRecords = times.length > 0
  const fastest = hasRecords ? Math.min(...times) : 0
  const slowest = hasRecords ? Math.max(...times) : 0
  const padding = hasRecords ? Math.max((slowest - fastest) * 0.12, fastest * 0.04) : 0
  const minTime = hasRecords ? Math.max(0, Math.floor((fastest - padding) / hour) * hour) : 0
  const maxTime = hasRecords ? Math.max(minTime + hour, Math.ceil((slowest + padding) / hour) * hour) : hour
  let hourStep = Math.max(1, Math.ceil((maxTime - minTime) / hour / 6)) * hour
  while (Math.ceil(maxTime / hourStep) - Math.floor(minTime / hourStep) > 6) {
    hourStep += hour
  }

  return {
    responsive: true,
    maintainAspectRatio: false,
    animation: { duration: 500 },
    interaction: { intersect: false, mode: 'index' },
    layout: { padding: { top: 12, right: 12 } },
    font: { family: 'Outfit, sans-serif' },
    plugins: {
      legend: { display: false },
      datalabels: false,
      tooltip: { enabled: false }
    },
    scales: {
      x: {
        type: 'linear',
        min: timestamps.length ? Math.min(...timestamps) : Date.now() - 365 * 24 * hour,
        max: Math.max(Date.now(), ...timestamps),
        ticks: {
          color: '#71717a',
          font: { family: 'Outfit, sans-serif', size: 12 },
          maxTicksLimit: 7,
          callback: value => new Date(value).toLocaleDateString('en-GB', {
            month: '2-digit',
            day: '2-digit',
            year: 'numeric',
            timeZone: 'UTC'
          })
        },
        grid: { color: 'rgba(255, 255, 255, 0.06)' },
        border: { display: false }
      },
      y: {
        min: Math.floor(minTime / hourStep) * hourStep,
        max: Math.ceil(maxTime / hourStep) * hourStep,
        ticks: {
          color: '#a1a1aa',
          font: { family: 'Outfit, sans-serif', size: 12 },
          maxTicksLimit: 7,
          stepSize: hourStep,
          callback: value => `${String(value / hour).padStart(2, '0')}:00`
        },
        grid: { color: 'rgba(255, 255, 255, 0.12)' },
        border: { display: false }
      }
    }
  }
})

const hoverHighlightPlugin = {
  id: 'progressionHover',
  afterEvent(chart, { event, inChartArea }) {
    if (event.type === 'mouseout' || !inChartArea) {
      activeInterval.value = null
      hovered.value = null
      return
    }
    if (event.type !== 'mousemove') return

    const xScale = chart.scales.x
    const yScale = chart.scales.y
    const timestamp = xScale.getValueForPixel(event.x)
    const series = props.comparisonRecords
      ? [props.records, props.comparisonRecords]
      : [props.records]
    const candidates = series.flatMap((records, playerIndex) => {
      let index = records.length - 1
      while (index >= 0 && records[index].timestamp > timestamp) index--
      if (index < 0) return []

      return [{
        records,
        index,
        playerIndex,
        y: yScale.getPixelForValue(records[index].time)
      }]
    })
    const selected = candidates.reduce((nearest, candidate) => (
      !nearest || Math.abs(candidate.y - event.y) < Math.abs(nearest.y - event.y)
        ? candidate
        : nearest
    ), null)
    if (!selected) {
      activeInterval.value = null
      hovered.value = null
      return
    }

    const { records, index, playerIndex, y } = selected
    const next = records[index + 1]
    activeInterval.value = {
      left: xScale.getPixelForValue(records[index].timestamp),
      right: next ? xScale.getPixelForValue(next.timestamp) : chart.chartArea.right
    }
    const alignRight = event.x > chart.width / 2
    const alignBottom = y > chart.height / 2
    hovered.value = {
      index,
      playerIndex,
      x: event.x + (alignRight ? -12 : 12),
      y: y + (alignBottom ? -12 : 12),
      alignRight,
      alignBottom
    }
  }
}
</script>

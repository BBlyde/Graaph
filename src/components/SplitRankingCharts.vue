<template>
  <div class="flex h-72 min-w-0 flex-col sm:h-80">
    <div class="relative min-h-0 flex-1">
      <Radar
        :key="chartKey"
        :data="radarChartData"
        :options="radarChartOptions"
      />
      <PlayerStatsTooltip
        v-if="tooltip.visible"
        :split-name="tooltip.splitName"
        :split="tooltip.split"
        :metric="tooltip.metric"
        :x="tooltip.x"
        :y="tooltip.y"
        :align-right="tooltip.alignRight"
        :align-center="tooltip.alignCenter"
        :anchor-to-point="true"
        :place-below="tooltip.placeBelow"
      />
    </div>
    <div class="flex shrink-0 justify-center gap-4 pt-2">
      <button
        v-for="series in legendSeries"
        :key="series.key"
        type="button"
        class="inline-flex items-center gap-1.5 text-xs"
        :aria-pressed="visibility[series.key]"
        @click="toggleSeries(series.key)"
      >
        <span
          class="h-3 w-3 rounded-full"
          :class="visibility[series.key] ? '' : 'opacity-40'"
          :style="{ backgroundColor: series.color }"
        />
        <span
          class="mt-0.5"
          :class="visibility[series.key] ? 'text-zinc-400' : 'text-zinc-600 line-through'"
        >
          {{ series.label }}
        </span>
      </button>
    </div>
  </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Radar } from 'vue-chartjs'
import PlayerStatsTooltip from '@/components/PlayerStatsTooltip.vue'
import {
  Chart as ChartJS,
  Filler,
  LineElement,
  PointElement,
  RadialLinearScale,
  RadarController,
  Tooltip
} from 'chart.js'

ChartJS.register(
  Filler,
  LineElement,
  PointElement,
  RadialLinearScale,
  RadarController,
  Tooltip
)

const props = defineProps({
  advancedData: {
    type: Object,
    required: true
  }
})

const splits = [
  { key: 'nether', label: 'Nether' },
  { key: 'bastion', label: 'Bastion' },
  { key: 'fortress', label: 'Fortress' },
  { key: 'stronghold', label: 'Stronghold' },
  { key: 'end', label: 'End' },
  { key: 'elytra', label: 'Elytra' },
  { key: 'credits', label: 'Credits' }
]
const tooltip = ref({
  visible: false,
  x: 0,
  y: 0,
  splitName: '',
  split: null,
  metric: '',
  alignRight: false,
  alignCenter: false,
  placeBelow: false
})
const splitColors = ['#512020', '#2d2b36', '#37181d', '#686b68', '#A5AB7D', '#a170a0', '#030b13']

const averageColor = '#27AE60'
const fastestColor = '#ffffff'
const labels = splits.map(split => split.label)
const legendSeries = [
  { key: 'average', label: 'Average', color: averageColor },
  { key: 'fastest', label: 'Fastest', color: fastestColor }
]
const visibility = ref({ average: true, fastest: false })
const chartKey = ref(0)

function toggleSeries(key) {
  visibility.value = { ...visibility.value, [key]: !visibility.value[key] }
  tooltip.value = { ...tooltip.value, visible: false }
  chartKey.value += 1
}

function renderTooltip({ chart, tooltip: chartTooltip }) {
  const dataPoint = chartTooltip.dataPoints?.[0]
  if (!chartTooltip.opacity || !dataPoint) {
    tooltip.value = { ...tooltip.value, visible: false }
    return
  }

  const split = splits[dataPoint.dataIndex]
  const splitStats = props.advancedData.data?.[split?.key]
  if (!split || !splitStats) {
    tooltip.value = { ...tooltip.value, visible: false }
    return
  }

  const { x, y } = dataPoint.element.tooltipPosition()
  const isNearRightEdge = x > chart.chartArea.right - 120
  const isNearLeftEdge = x < chart.chartArea.left + 80
  tooltip.value = {
    visible: true,
    x,
    y,
    splitName: split.label,
    split: splitStats,
    metric: dataPoint.dataset.label.toLowerCase(),
    alignRight: isNearRightEdge,
    alignCenter: !isNearRightEdge && !isNearLeftEdge,
    placeBelow: y - chart.chartArea.top < 90
  }
}

const rankings = computed(() => ({
  average: splits.map(({ key }) => props.advancedData.data?.[key]?.lbAvg ?? null),
  fastest: splits.map(({ key }) => props.advancedData.data?.[key]?.lbFastest ?? null)
}))

const rankValues = computed(() => [
  ...(visibility.value.average ? rankings.value.average : []),
  ...(visibility.value.fastest ? rankings.value.fastest : [])
].filter(rank => Number.isFinite(rank)))
const minRank = computed(() => rankValues.value.length
  ? Math.max(1, Math.min(...rankValues.value) - 1)
  : 1)
const maxRank = computed(() => rankValues.value.length
  ? Math.max(...rankValues.value) + 1
  : 2)

const radarChartData = computed(() => ({
  labels,
  datasets: [
    {
      label: 'Average',
      hidden: !visibility.value.average,
      data: rankings.value.average,
      borderColor: averageColor,
      backgroundColor: 'rgba(39, 174, 96, 0.14)',
      pointBackgroundColor: splitColors,
      pointBorderColor: '#151517',
      pointRadius: 4,
      pointHoverRadius: 5,
      borderWidth: 2,
      showLine: true,
      tension: 0,
      spanGaps: false
    },
    {
      label: 'Fastest',
      hidden: !visibility.value.fastest,
      data: rankings.value.fastest,
      borderColor: fastestColor,
      backgroundColor: 'rgba(255, 255, 255, 0.14)',
      pointBackgroundColor: splitColors,
      pointBorderColor: '#151517',
      pointRadius: 4,
      pointHoverRadius: 5,
      borderWidth: 2,
      showLine: true,
      tension: 0,
      spanGaps: false
    }
  ]
}))

const radarChartOptions = computed(() => ({
  responsive: true,
  maintainAspectRatio: false,
  plugins: {
    legend: { display: false },
    datalabels: { display: false },
    tooltip: {
      enabled: false,
      external: renderTooltip,
      mode: 'nearest',
      intersect: true,
      displayColors: false
    }
  },
  scales: {
    r: {
      reverse: true,
      min: minRank.value,
      max: maxRank.value,
      ticks: {
        display: false,
        color: '#71717a',
        precision: 0,
        stepSize: Math.max(1, Math.ceil((maxRank.value - minRank.value) / 4)),
        callback: value => `#${value}`,
        backdropColor: 'transparent'
      },
      pointLabels: {
        color: '#a1a1aa',
        font: { family: 'Outfit, sans-serif', size: 12 }
      },
      grid: { color: 'rgba(255, 255, 255, 0.08)' },
      angleLines: { color: 'rgba(255, 255, 255, 0.08)' }
    }
  }
}))
</script>

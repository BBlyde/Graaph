<template>
  <div class="flex min-w-0 flex-col" :class="comparisonData ? 'h-80 sm:h-88' : expanded ? 'h-76 sm:h-84' : 'h-72 sm:h-80'">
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
        :comparison-rows="tooltip.comparisonRows"
        :metric="tooltip.metric"
        :rank-only="true"
        :x="tooltip.x"
        :y="tooltip.y"
        :align-right="tooltip.alignRight"
        :align-center="tooltip.alignCenter"
        :anchor-to-point="true"
        :place-below="tooltip.placeBelow"
      />
    </div>
    <div
      class="flex shrink-0 flex-wrap justify-center gap-x-4 gap-y-2 pt-2"
      role="group"
      :aria-label="comparisonData ? 'Split ranking metric' : 'Split ranking series'"
    >
      <button
        v-for="series in legendSeries"
        :key="series.key"
        type="button"
        class="inline-flex items-center gap-1.5 text-xs"
        :aria-pressed="isSeriesVisible(series.key)"
        @click="toggleSeries(series.key)"
      >
        <span
          class="h-0.5 w-4"
          :class="[isSeriesVisible(series.key) ? '' : 'opacity-40', series.dashed ? 'border-t-2 border-dotted' : '']"
          :style="series.dashed ? { borderColor: series.color } : { backgroundColor: series.color }"
          aria-hidden="true"
        />
        <span
          class="mt-0.5"
          :class="isSeriesVisible(series.key) ? 'text-zinc-400' : 'text-zinc-600 line-through'"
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
  },
  comparisonData: {
    type: Object,
    default: null
  },
  expanded: {
    type: Boolean,
    default: false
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
const averageColor = '#ffffff'
const fastestColor = '#27AE60'
const comparisonPlayerOneColor = '#ffffff'
const comparisonPlayerTwoColor = '#27AE60'
const labels = splits.map(split => split.label)
const legendSeries = computed(() => props.comparisonData
  ? [
      { key: 'average', label: 'Average', color: comparisonPlayerOneColor },
      { key: 'fastest', label: 'Fastest', color: comparisonPlayerOneColor, dashed: true }
    ]
  : [
      { key: 'average', label: 'Average', color: averageColor },
      { key: 'fastest', label: 'Fastest', color: fastestColor }
    ]
)
const visibility = ref({ average: true, fastest: false, comparisonAverage: true, comparisonFastest: false })
const selectedComparisonMetric = ref('average')
const chartKey = ref(0)

function isSeriesVisible(key) {
  return props.comparisonData
    ? selectedComparisonMetric.value === key
    : visibility.value[key]
}

function toggleSeries(key) {
  if (props.comparisonData) {
    selectedComparisonMetric.value = selectedComparisonMetric.value === key ? null : key
  } else {
    visibility.value = { ...visibility.value, [key]: !visibility.value[key] }
  }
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
  const isFastest = dataPoint.dataset.label.toLowerCase().includes('fastest')
  const comparisonRows = props.comparisonData
    ? [props.advancedData, props.comparisonData].map(player => {
        const playerSplitStats = player.data?.[split.key]
        const rank = isFastest ? playerSplitStats?.lbFastest : playerSplitStats?.lbAvg
        return {
          nickname: player.nickname,
          lines: [{
            label: isFastest ? 'Fastest' : 'Average',
            value: rank == null ? '-' : `#${rank}`
          }]
        }
      })
    : []
  tooltip.value = {
    visible: true,
    x,
    y,
    splitName: split.label,
    split: splitStats,
    metric: dataPoint.dataset.label.toLowerCase(),
    comparisonRows,
    alignRight: isNearRightEdge,
    alignCenter: !isNearRightEdge && !isNearLeftEdge,
    placeBelow: y - chart.chartArea.top < 90
  }
}

const rankings = computed(() => ({
  average: splits.map(({ key }) => props.advancedData.data?.[key]?.lbAvg ?? null),
  fastest: splits.map(({ key }) => props.advancedData.data?.[key]?.lbFastest ?? null),
  comparisonAverage: splits.map(({ key }) => props.comparisonData?.data?.[key]?.lbAvg ?? null),
  comparisonFastest: splits.map(({ key }) => props.comparisonData?.data?.[key]?.lbFastest ?? null)
}))

const rankValues = computed(() => {
  const values = [
    ...(isSeriesVisible('average') ? rankings.value.average : []),
    ...(isSeriesVisible('fastest') ? rankings.value.fastest : [])
  ]
  if (props.comparisonData) {
    if (isSeriesVisible('average')) values.push(...rankings.value.comparisonAverage)
    if (isSeriesVisible('fastest')) values.push(...rankings.value.comparisonFastest)
  }
  return values.filter(rank => Number.isFinite(rank) && rank >= 1)
})
const minRank = computed(() => rankValues.value.length
  ? Math.max(1, Math.min(...rankValues.value) - 1)
  : 1)
const maxRank = computed(() => rankValues.value.length
  ? Math.max(...rankValues.value) + 1
  : 2)

const radarChartData = computed(() => {
  const datasets = [
    {
      label: props.comparisonData ? `${props.advancedData.nickname} Average` : 'Average',
      hidden: !isSeriesVisible('average'),
      data: rankings.value.average,
      borderColor: props.comparisonData ? comparisonPlayerOneColor : averageColor,
      backgroundColor: 'rgba(255, 255, 255, 0.14)',
      pointBackgroundColor: props.comparisonData ? comparisonPlayerOneColor : averageColor
    },
    {
      label: props.comparisonData ? `${props.advancedData.nickname} Fastest` : 'Fastest',
      hidden: !isSeriesVisible('fastest'),
      data: rankings.value.fastest,
      borderColor: props.comparisonData ? comparisonPlayerOneColor : fastestColor,
      backgroundColor: props.comparisonData ? 'rgba(255, 255, 255, 0.06)' : 'rgba(39, 174, 96, 0.14)',
      pointBackgroundColor: props.comparisonData ? comparisonPlayerOneColor : fastestColor,
      borderDash: props.comparisonData ? [2, 3] : []
    }
  ].map(dataset => ({
    ...dataset,
    pointBorderColor: '#151517',
    pointRadius: 4,
    pointHoverRadius: 5,
    borderWidth: 2,
    showLine: true,
    tension: 0,
    spanGaps: false
  }))

  if (props.comparisonData) {
    datasets.push(
      {
        label: `${props.comparisonData.nickname} Average`,
        hidden: !isSeriesVisible('average'),
        data: rankings.value.comparisonAverage,
        borderColor: comparisonPlayerTwoColor,
        backgroundColor: 'rgba(39, 174, 96, 0.14)',
        pointBackgroundColor: comparisonPlayerTwoColor,
        pointBorderColor: '#151517',
        pointRadius: 4,
        pointHoverRadius: 5,
        borderWidth: 2,
        showLine: true,
        tension: 0,
        spanGaps: false
      },
      {
        label: `${props.comparisonData.nickname} Fastest`,
        hidden: !isSeriesVisible('fastest'),
        data: rankings.value.comparisonFastest,
        borderColor: comparisonPlayerTwoColor,
        backgroundColor: 'rgba(39, 174, 96, 0.06)',
        pointBackgroundColor: comparisonPlayerTwoColor,
        borderDash: [2, 3],
        pointBorderColor: '#151517',
        pointRadius: 4,
        pointHoverRadius: 5,
        borderWidth: 2,
        showLine: true,
        tension: 0,
        spanGaps: false
      }
    )
  }
  return { labels, datasets }
})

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
      displayColors: false,
      backgroundColor: '#101011',
      titleColor: '#f4f4f5',
      bodyColor: '#d4d4d8',
      borderColor: 'rgba(255, 255, 255, 0.15)',
      borderWidth: 1,
      callbacks: undefined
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

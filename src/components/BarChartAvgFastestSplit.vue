<template>
    <div>
        <div class="relative h-64 sm:h-72">
            <Line ref="chartInstance" :data="chartData" :options="chartOptions" />
            <PlayerStatsTooltip
                v-if="tooltip.visible"
                :split-name="tooltip.splitName"
                :split="tooltip.split"
                :comparison-rows="tooltip.comparisonRows"
                :metric="tooltip.metric"
                :show-counter="false"
                :show-conversion="false"
                :x="tooltip.x"
                :y="tooltip.y"
                :align-right="tooltip.alignRight"
                :anchor-to-point="true"
                :center-vertically="true"
            />
        </div>
        <div
            v-if="comparisonData"
            class="flex flex-wrap justify-center gap-x-4 gap-y-2 pt-2"
            role="group"
            aria-label="Split timing metric"
        >
            <button
                v-for="metric in comparisonMetrics"
                :key="metric.value"
                type="button"
                class="inline-flex items-center gap-1.5 text-xs"
                :aria-pressed="selectedComparisonMetric === metric.value"
                @click="toggleComparisonMetric(metric.value)"
            >
                <span
                    class="h-0.5 w-4"
                    :class="[
                        selectedComparisonMetric === metric.value ? '' : 'opacity-40',
                        metric.dashed ? 'border-t-2 border-dotted' : ''
                    ]"
                    :style="metric.dashed
                        ? { borderColor: comparisonPlayerOneColor }
                        : { backgroundColor: comparisonPlayerOneColor }"
                    aria-hidden="true"
                ></span>
                <span :class="selectedComparisonMetric === metric.value ? 'text-zinc-400' : 'text-zinc-600 line-through'">
                    {{ metric.label }}
                </span>
            </button>
        </div>
        <div v-else class="flex flex-wrap justify-center gap-x-4 gap-y-2 pt-2" role="group" aria-label="Split timing series">
            <button
                v-for="series in legendSeries"
                :key="series.key"
                type="button"
                class="inline-flex items-center gap-1.5 text-xs"
                :aria-pressed="visibility[series.key]"
                @click="toggleSeries(series.key)"
            >
                <span
                    class="h-0.5 w-4"
                    :class="[visibility[series.key] ? '' : 'opacity-40', series.dashed ? 'border-t-2 border-dotted' : '']"
                    :style="series.dashed ? { borderColor: series.color } : { backgroundColor: series.color }"
                    aria-hidden="true"
                ></span>
                <span :class="visibility[series.key] ? 'text-zinc-400' : 'text-zinc-600 line-through'">
                    {{ series.label }}
                </span>
            </button>
        </div>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Line } from 'vue-chartjs'
import { Chart as ChartJS, Title, Tooltip, LineController, LineElement, PointElement, CategoryScale, LinearScale } from 'chart.js'
import ChartDataLabels from 'chartjs-plugin-datalabels'
import PlayerStatsTooltip from '@/components/PlayerStatsTooltip.vue'
import { getSplitColor } from '@/utils/splitColors.js'

ChartJS.register(Title, Tooltip, LineController, LineElement, PointElement, CategoryScale, LinearScale, ChartDataLabels)

Tooltip.positioners.playerStatsLine = function (items) {
    const activeItem = items[0]
    const element = activeItem?.element
    if (!element) return false

    const point = element.tooltipPosition()
    const isLastBar = activeItem.index === this.chart.data.labels.length - 1
    return isLastBar ? { ...point, xAlign: 'right', yAlign: 'bottom' } : point
}

const props = defineProps({
    advancedData: {
        type: Object,
        required: true
    },
    comparisonData: {
        type: Object,
        default: null
    }
})

const splits = ['Nether', 'Bastion', 'Fortress', 'Stronghold', 'End', 'Elytra', 'Credits']
const splitKeys = ['nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits']
const splitColors = splitKeys.map(getSplitColor)
const averageColor = '#f4f4f5'
const fastestColor = '#27AE60'
const comparisonPlayerOneColor = '#f4f4f5'
const comparisonPlayerTwoColor = '#27AE60'
const comparisonMetrics = [
    {
        value: 'average',
        label: 'Average',
        dashed: false
    },
    {
        value: 'fastest',
        label: 'Fastest',
        dashed: true
    }
]
const selectedComparisonMetric = ref('average')
const legendSeries = [
    { key: 'average', label: 'Average', color: averageColor },
    { key: 'fastest', label: 'Fastest', color: fastestColor }
]
const visibility = ref({
    average: true,
    fastest: !props.comparisonData,
})
const chartInstance = ref(null)

function toggleComparisonMetric(metric) {
    selectedComparisonMetric.value = selectedComparisonMetric.value === metric ? null : metric
}

function toggleSeries(key) {
    const show = !visibility.value[key]
    visibility.value = { ...visibility.value, [key]: !visibility.value[key] }
    tooltip.value = { ...tooltip.value, visible: false }
    const chart = chartInstance.value?.chart
    if (chart) {
        const datasetIndices = {
            average: [0],
            fastest: [1],
            comparisonAverage: [2],
            comparisonFastest: [3]
        }[key]
        datasetIndices.forEach(datasetIndex =>
            chart.setDatasetVisibility(datasetIndex, visibility.value[key])
        )
        chart.update(context => {
            if (!datasetIndices.includes(context.datasetIndex)) return 'none'
            return show ? 'show' : 'hide'
        })
    }
}

const chartData = computed(() => {
    const datasets = [
        {
            label: props.comparisonData ? `${props.advancedData.nickname} Average` : 'Average',
            data: splitKeys.map(split => props.advancedData.data[split].avg),
            borderColor: props.comparisonData ? comparisonPlayerOneColor : averageColor,
            backgroundColor: splitColors,
            pointBackgroundColor: splitColors,
            pointBorderColor: '#151517',
            pointRadius: 5,
            pointHoverRadius: 5,
            borderWidth: 2,
            tension: 0
        },
        {
            label: props.comparisonData ? `${props.advancedData.nickname} Fastest` : 'Fastest',
            hidden: true,
            data: splitKeys.map(split => props.advancedData.data[split].fastest),
            borderColor: props.comparisonData ? comparisonPlayerOneColor : fastestColor,
            borderDash: props.comparisonData ? [2, 3] : [],
            backgroundColor: splitColors,
            pointBackgroundColor: splitColors,
            pointBorderColor: '#151517',
            pointRadius: 5,
            pointHoverRadius: 5,
            borderWidth: 2,
            tension: 0
        }
    ]

    if (props.comparisonData) {
        datasets.push(
            {
                label: `${props.comparisonData.nickname} Average`,
                data: splitKeys.map(split => props.comparisonData.data[split].avg),
                borderColor: comparisonPlayerTwoColor,
                backgroundColor: splitColors,
                pointBackgroundColor: splitColors,
                pointBorderColor: '#151517',
                pointRadius: 5,
                pointHoverRadius: 5,
                borderWidth: 2,
                tension: 0
            },
            {
                label: `${props.comparisonData.nickname} Fastest`,
                hidden: true,
                data: splitKeys.map(split => props.comparisonData.data[split].fastest),
                borderColor: comparisonPlayerTwoColor,
                borderDash: [2, 3],
                backgroundColor: splitColors,
                pointBackgroundColor: splitColors,
                pointBorderColor: '#151517',
                pointRadius: 5,
                pointHoverRadius: 5,
                borderWidth: 2,
                tension: 0
            }
        )
    }

    datasets.forEach((dataset, index) => {
        if (props.comparisonData) {
            const datasetMetric = index % 2 === 0 ? 'average' : 'fastest'
            dataset.hidden = selectedComparisonMetric.value === null ||
                datasetMetric !== selectedComparisonMetric.value
        } else {
            const visibilityKey = index === 0 ? 'average' : 'fastest'
            dataset.hidden = !visibility.value[visibilityKey]
        }
    })
    return { labels: splits, datasets }
})

const chartValues = computed(() => chartData.value.datasets.flatMap(dataset => dataset.data))
const hasData = computed(() => chartValues.value.some(value => Number.isFinite(value) && value > 0))

const minuteTickStep = computed(() => {
    const values = chartValues.value.filter(Number.isFinite)
    const maxMinutes = Math.max(0, ...values) / 60000
    const targetStep = maxMinutes / 4
    if (targetStep <= 1) return 60000

    const magnitude = 10 ** Math.floor(Math.log10(targetStep))
    const normalizedStep = targetStep / magnitude
    const niceStep = normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10
    return niceStep * magnitude * 60000
})
const chartMax = computed(() => {
    const maxValue = Math.max(0, ...chartValues.value.filter(Number.isFinite))
    return maxValue > 0
        ? Math.ceil(maxValue / minuteTickStep.value) * minuteTickStep.value
        : undefined
})

const tooltip = ref({ visible: false, x: 0, y: 0, splitName: '', split: null, metric: '' })

function formatMsToMinSec(ms) {
    if (!Number.isFinite(ms)) return ''
    const minutes = Math.floor(ms / 60000)
    const seconds = Math.floor((ms % 60000) / 1000)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function renderTooltip({ chart, tooltip: chartTooltip }) {
    const dataPoint = chartTooltip.dataPoints?.[0]
    if (!chartTooltip.opacity || !dataPoint) {
        tooltip.value = { ...tooltip.value, visible: false }
        return
    }

    const { x, y } = dataPoint.element.tooltipPosition()
    const placeOnLeft = dataPoint.dataIndex === chart.data.labels.length - 1
    const splitIndex = dataPoint.dataIndex
    const splitStats = props.advancedData.data[splitKeys[splitIndex]]
    const isFastest = dataPoint.datasetIndex % 2 === 1
    const comparisonRows = props.comparisonData
        ? [props.advancedData, props.comparisonData].map(player => {
            const playerSplitStats = player.data?.[splitKeys[splitIndex]]
            const value = isFastest ? playerSplitStats?.fastest : playerSplitStats?.avg
            return {
                nickname: player.nickname,
                lines: [{
                    label: isFastest ? 'Fastest' : 'Average',
                    value: Number.isFinite(value) ? formatMsToMinSec(value) : 'No data',
                    rank: isFastest ? playerSplitStats?.lbFastest ?? null : playerSplitStats?.lbAvg ?? null
                }]
            }
        })
        : []
    tooltip.value = {
        visible: true,
        x: x + (placeOnLeft ? -8 : 8),
        y,
        alignRight: placeOnLeft,
        splitName: dataPoint.label,
        split: splitStats,
        metric: dataPoint.dataset.label.toLowerCase(),
        comparisonRows
    }
}

function getDataLabelAlignment(context) {
    if (!props.comparisonData) {
        return context.datasetIndex % 2 === 0 ? 'top' : 'bottom'
    }

    const isPlayerOne = context.datasetIndex < 2
    const pairedDatasetIndex = isPlayerOne
        ? context.datasetIndex + 2
        : context.datasetIndex - 2
    const value = context.dataset.data[context.dataIndex]
    const pairedValue = context.chart.data.datasets[pairedDatasetIndex]?.data[context.dataIndex]

    if (!Number.isFinite(pairedValue) || value === pairedValue) {
        return isPlayerOne ? 'bottom' : 'top'
    }
    return value < pairedValue ? 'bottom' : 'top'
}

const chartOptions = computed(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: {
        duration: 1500,
        easing: 'easeOutQuart',
        delay: context => context.type === 'data'
            ? context.dataIndex * 110 + context.datasetIndex * 70
            : 0
    },
    transitions: {
        show: {
            animations: {
                colors: { duration: 160, delay: 0 }
            }
        },
        hide: {
            animations: {
                colors: { duration: 160, delay: 0 }
            }
        }
    },
    font: { family: 'Outfit, sans-serif' },
    layout: {
        padding: { top: 20 }
    },
    plugins: {
        legend: {
            display: false
        },
        title: {
            display: false
        },
        datalabels: {
            color: context => context.dataset.borderColor,
            anchor: 'end',
            align: getDataLabelAlignment,
            clamp: true,
            display: context => Number.isFinite(context.dataset.data[context.dataIndex]) && context.dataset.data[context.dataIndex] > 0,
            formatter: formatMsToMinSec,
            font: {
                weight: 'bold',
                family: 'Outfit, sans-serif',
                size: 12
            },
        },
        tooltip: {
            enabled: false,
            external: renderTooltip,
            mode: 'nearest',
            axis: 'xy',
            intersect: true,
            position: 'playerStatsLine',
            displayColors: false,
            caretAlign: 'center',
            backgroundColor: '#101011',
            titleColor: '#f4f4f5',
            bodyColor: '#d4d4d8',
            borderColor: 'rgba(255, 255, 255, 0.15)',
            borderWidth: 1,
            callbacks: undefined
        }
    },
    scales: {
        x: {
            ticks: {
                color: '#a1a1aa',
                font: { family: 'Outfit, sans-serif', size: 12 }
            },
            grid: { display: false },
            border: { display: false }
        },
        y: {
            beginAtZero: true,
            max: chartMax.value,
            ticks: {
                color: '#71717a',
                maxTicksLimit: 5,
                stepSize: minuteTickStep.value,
                font: { family: 'Outfit, sans-serif', size: 12 },
                callback: value => !hasData.value && value > 0 ? '' : formatMsToMinSec(value)
            },
            grid: {
                color: context => !hasData.value && context.tick.value > 0
                    ? 'transparent'
                    : 'rgba(255, 255, 255, 0.06)'
            },
            border: { display: false }
        }
    }
}))
</script>

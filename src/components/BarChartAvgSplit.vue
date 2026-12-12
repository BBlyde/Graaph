<template>
    <div class="relative h-80 sm:h-96">
        <Bar :key="selectedMetric" :data="chartData" :options="chartOptions" />
        <div
            v-if="tooltip.visible"
            class="pointer-events-none absolute z-10 border border-white/15 bg-[#101011] px-3 py-2 text-xs text-white shadow-lg"
            :style="{
                left: `${tooltip.x}px`,
                top: `${tooltip.y}px`,
                transform: `translate(-50%, ${tooltip.placeBelow ? '0' : '-100%'})`
            }"
            role="tooltip"
        >
            <div v-for="(line, index) in tooltip.lines" :key="index" class="mb-2 whitespace-nowrap last:mb-0">
                <div>{{ line.label }}: <span class="text-[#27AE60]">{{ line.counter || 'No data' }}</span> runs ({{ formatRank(line.lbCounter) }})</div>
                <div>{{ selectedMetricLabel }}: <span class="text-[#27AE60]">{{ line.time || 'No data' }}</span> ({{ formatRank(line.selectedRank) }})</div>
            </div>
        </div>
    </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Bar } from 'vue-chartjs'
import {
    Chart as ChartJS,
    Title,
    Tooltip,
    Legend,
    BarElement,
    CategoryScale,
    LinearScale,
} from 'chart.js'
import { getSplitColor } from '@/utils/splitColors.js'

ChartJS.register(Title, Tooltip, Legend, BarElement, CategoryScale, LinearScale)

Tooltip.positioners.segmentCenter = function (items) {
    const activeItem = items[0]
    const element = activeItem?.element
    if (!element) return false

    const center = element.getCenterPoint()
    const top = center.y - element.height / 2
    const bottom = center.y + element.height / 2
    const estimatedHeight = 18 + items.length * 56
    const placeBelow = this.chart.chartArea.bottom - bottom >= estimatedHeight

    return {
        x: center.x,
        y: placeBelow ? bottom : top,
        xAlign: 'center',
        yAlign: placeBelow ? 'top' : 'bottom'
    }
}

const props = defineProps({
    segmentAverages: {
        type: Object,
        required: true
    },
    segmentStats: {
        type: Object,
        required: true
    },
    selectedMetric: {
        type: String,
        required: true
    }
})

const selectedMetricLabel = computed(() => props.selectedMetric === 'fastest' ? 'Fastest' : 'Average')

function formatMsToMinSec(ms) {
    if (!Number.isFinite(ms)) return ''
    const minutes = Math.floor(ms / 60000)
    const seconds = Math.floor((ms % 60000) / 1000)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
}

function formatRank(rank) {
    return rank == null ? '-' : `#${rank}`
}

const dataLabelFont = {
    weight: 'bold',
    family: 'Outfit, sans-serif',
    size: 12
}

function canFitDataLabel(context) {
    const value = context.dataset.data[context.dataIndex]
    if (!Number.isFinite(value) || value <= 0) return false

    const bar = context.chart.getDatasetMeta(context.datasetIndex).data[context.dataIndex]
    // Use the final (post-animation) width so labels update on data change, not only on hover
    const barWidth = bar?.getProps(['width'], true).width
    if (!Number.isFinite(barWidth)) return false

    const canvas = context.chart.ctx
    canvas.save()
    canvas.font = `${dataLabelFont.weight} ${dataLabelFont.size}px ${dataLabelFont.family}`
    const labelWidth = canvas.measureText(formatMsToMinSec(value)).width
    canvas.restore()

    return labelWidth + 4 <= barWidth
}

const tooltip = ref({ visible: false, x: 0, y: 0, placeBelow: false, lines: [] })
const segmentKeys = ['overworld', 'nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra']
const periodKeys = ['avg1d', 'avg7d', 'avg30d', 'avgAT']

function renderTooltip({ chart, tooltip: chartTooltip }) {
    const dataPoints = chartTooltip.dataPoints
    if (!chartTooltip.opacity || !dataPoints?.length) {
        tooltip.value = { ...tooltip.value, visible: false }
        return
    }

    const element = dataPoints[0].element
    const center = element.getCenterPoint()
    const top = center.y - element.height / 2
    const bottom = center.y + element.height / 2
    const estimatedHeight = 18 + dataPoints.length * 56
    const placeBelow = chart.chartArea.bottom - bottom >= estimatedHeight

    tooltip.value = {
        visible: true,
        x: center.x,
        y: placeBelow ? bottom : top,
        placeBelow,
        lines: dataPoints.map(dataPoint => {
            const segment = segmentKeys[dataPoint.datasetIndex]
            const period = periodKeys[dataPoint.dataIndex]
            const stats = props.segmentStats[segment]?.[period] ?? {}

            return {
                label: dataPoint.dataset.label,
                time: formatMsToMinSec(dataPoint.raw),
                counter: stats.counter,
                lbCounter: stats.lbCounter,
                selectedRank: props.selectedMetric === 'fastest' ? stats.lbFastest : stats.lbAvg
            }
        })
    }
}

const chartData = computed(() => ({
    labels: ['24 hours', '7 Days', '30 Days', 'All Time'],
    datasets: [
        {
            label: 'Overworld',
            data: periodKeys.map(period => props.selectedMetric === 'fastest'
                ? props.segmentStats.overworld?.[period]?.fastest
                : props.segmentAverages.overworld?.[period]),
            backgroundColor: getSplitColor('overworld'),
            borderWidth: 0,
        },
        {
            label: 'Nether',
            data: periodKeys.map(period => props.selectedMetric === 'fastest'
                ? props.segmentStats.nether?.[period]?.fastest
                : props.segmentAverages.nether?.[period]),
            backgroundColor: getSplitColor('nether'),
            borderWidth: 0,
        },
        {
            label: 'Bastion',
            data: periodKeys.map(period => props.selectedMetric === 'fastest'
                ? props.segmentStats.bastion?.[period]?.fastest
                : props.segmentAverages.bastion?.[period]),
            backgroundColor: getSplitColor('bastion'),
            borderWidth: 0,
        },
        {
            label: 'Fortress',
            data: periodKeys.map(period => props.selectedMetric === 'fastest'
                ? props.segmentStats.fortress?.[period]?.fastest
                : props.segmentAverages.fortress?.[period]),
            backgroundColor: getSplitColor('fortress'),
            borderWidth: 0,
        },
        {
            label: 'Stronghold',
            data: periodKeys.map(period => props.selectedMetric === 'fastest'
                ? props.segmentStats.stronghold?.[period]?.fastest
                : props.segmentAverages.stronghold?.[period]),
            backgroundColor: getSplitColor('stronghold'),
            borderWidth: 0,
        },
        {
            label: 'End',
            data: periodKeys.map(period => props.selectedMetric === 'fastest'
                ? props.segmentStats.end?.[period]?.fastest
                : props.segmentAverages.end?.[period]),
            backgroundColor: getSplitColor('end'),
            borderWidth: 0,
        },
        {
            label: 'Outer End',
            data: periodKeys.map(period => props.selectedMetric === 'fastest'
                ? props.segmentStats.elytra?.[period]?.fastest
                : props.segmentAverages.elytra?.[period]),
            backgroundColor: getSplitColor('elytra'),
            borderWidth: 0,
        }
    ],
}))

const maxStackedTime = computed(() => Math.max(
    0,
    ...chartData.value.labels.map((_, index) =>
        chartData.value.datasets.reduce((total, dataset) => {
            const value = dataset.data[index]
            return total + (Number.isFinite(value) ? value : 0)
        }, 0)
    )
))
const minuteTickStep = computed(() => {
    const maxMinutes = maxStackedTime.value / 60000
    const targetMinuteStep = maxMinutes / 4
    if (targetMinuteStep <= 1) return 60000

    const magnitude = 10 ** Math.floor(Math.log10(targetMinuteStep))
    const normalizedStep = targetMinuteStep / magnitude
    const niceStep = normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10
    return niceStep * magnitude * 60000
})

const chartOptions = computed(() => ({
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    animation: {
        duration: 1500,
        easing: 'easeOutQuart',
        delay: context => context.type === 'data'
            ? context.dataIndex * 110 + context.datasetIndex * 70
            : 0
    },
    font: { family: 'Outfit, sans-serif' },
    plugins: {
        legend: {
            position: 'bottom',
            labels: {
                color: '#a1a1aa',
                padding: 14,
                boxWidth: 10,
                boxHeight: 10,
                font: { family: 'Outfit, sans-serif', size: 12 }
            }
        },
        title: {
            display: false
        },
        datalabels: {
            color: '#fff',
            anchor: 'center',
            align: 'center',
            clamp: true,
            display: canFitDataLabel,
            formatter: (value) => {
                return formatMsToMinSec(value);
            },
            font: dataLabelFont,
        },
        tooltip: {
            enabled: false,
            external: renderTooltip,
            position: 'segmentCenter',
            xAlign: 'center',
            yAlign: 'bottom',
            caretAlign: 'center',
            backgroundColor: '#101011',
            borderColor: 'rgba(255, 255, 255, 0.14)',
            borderWidth: 1,
            padding: 12,
            titleColor: '#ffffff',
            bodyColor: '#d4d4d8',
            titleFont: { family: 'Outfit, sans-serif', weight: '600' },
            bodyFont: { family: 'Outfit, sans-serif' },
            callbacks: {
                title: items => items[0]?.label ?? '',
                label: context => {
                    const time = formatMsToMinSec(context.raw)
                    return time ? `${context.dataset.label}: ${time}` : `${context.dataset.label}: no data`
                },
            }
        }
    },
    scales: {
        x: {
            stacked: true,
            ticks: {
                color: '#71717a',
                maxTicksLimit: 5,
                stepSize: minuteTickStep.value,
                font: { family: 'Outfit, sans-serif', size: 12 },
                callback: value => formatMsToMinSec(value)
            },
            grid: { color: 'rgba(255, 255, 255, 0.06)' },
            border: { display: false }
        },
        y: {
            stacked: true,
            ticks: { color: '#a1a1aa', font: { family: 'Outfit, sans-serif', size: 12 } },
            grid: { display: false },
            border: { display: false }
        },
    },
}))
</script>
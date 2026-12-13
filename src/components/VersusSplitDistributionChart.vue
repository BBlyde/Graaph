<template>
    <div>
        <div class="relative h-80 sm:h-96">
            <Bar ref="chartInstance" :data="chartData" :options="chartOptions" :plugins="[runnerHeadAxisPlugin]" />
            <div
                v-if="tooltip"
                ref="tooltipElement"
                class="pointer-events-none absolute z-10 w-max whitespace-nowrap rounded border border-white/15 bg-[#101011] px-3 pb-1 pt-0.5 text-right text-xs text-white shadow-lg"
                :style="{ left: `${tooltip.left}px`, top: `${tooltip.top}px`, visibility: tooltip.positioned ? 'visible' : 'hidden' }"
                role="tooltip"
            >
                <div class="text-xs">
                    <span>
                        {{ tooltip.row.label }}:
                        <span class="text-primarry">{{ tooltip.row.count }}</span>
                    </span>
                </div>
                <div>Fastest: <span class="text-primarry">{{ formatDuration(tooltip.row.min) }}</span></div>
                <div>25%: <span class="text-primarry">{{ formatDuration(tooltip.row.q1) }}</span></div>
                <div>Median: <span class="text-primarry">{{ formatDuration(tooltip.row.median) }}</span></div>
                <div>75%: <span class="text-primarry">{{ formatDuration(tooltip.row.q3) }}</span></div>
                <div>Slowest: <span class="text-primarry">{{ formatDuration(tooltip.row.max) }}</span></div>
            </div>
        </div>
        <p v-if="hasDistribution" class="mt-2 text-center text-xs text-zinc-500">
            Fastest to slowest; middle box : 50% of runs; white/green line : median
        </p>
    </div>
</template>

<script setup>
import { computed, nextTick, ref, watch } from 'vue'
import { Bar } from 'vue-chartjs'
import { BarElement, CategoryScale, Chart as ChartJS, LinearScale, Tooltip } from 'chart.js'
import { getRunnerHeadUrl } from '@/services/playerService.js'
import { getSplitColor } from '@/utils/splitColors.js'

ChartJS.register(BarElement, CategoryScale, LinearScale, Tooltip)

const props = defineProps({
    segmentTimes: { type: Array, required: true },
    nicknames: { type: Array, required: true },
    selectedDays: { type: Number, required: true },
    page: { type: Number, required: true }
})

const splits = [
    { label: 'Overworld', key: 'overworld' },
    { label: 'Nether', key: 'nether' },
    { label: 'Bastion', key: 'bastion' },
    { label: 'Fortress', key: 'fortress' },
    { label: 'Stronghold', key: 'stronghold' },
    { label: 'End', key: 'end' },
    { label: 'Outer End', key: 'elytra' }
]
const periodKeys = { 1: 'avg1d', 7: 'avg7d', 30: 'avg30d', 9999: 'avgAT' }
const maxSplitTimeMs = 60 * 60 * 1000

function formatDuration(milliseconds) {
    if (!Number.isFinite(milliseconds)) return ''
    const minutes = Math.floor(milliseconds / 60000)
    const seconds = Math.floor((milliseconds % 60000) / 1000)
    return `${minutes}:${String(seconds).padStart(2, '0')}`
}

function quantile(sorted, ratio) {
    const position = (sorted.length - 1) * ratio
    const lower = Math.floor(position)
    const upper = Math.ceil(position)
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (position - lower)
}

const rows = computed(() => {
    const periodKey = periodKeys[props.selectedDays]
    const visibleSplits = props.page === 1 ? splits.slice(0, 4) : splits.slice(4)
    return visibleSplits.flatMap(split => props.nicknames.map((nickname, playerIndex) => {
        const sorted = [...(props.segmentTimes[playerIndex]?.[split.key]?.[periodKey] ?? [])]
            .filter(time => Number.isFinite(time) && time > 0 && time <= maxSplitTimeMs)
            .sort((a, b) => a - b)
        if (sorted.length < 2) return null
        return {
            ...split,
            color: getSplitColor(split.key),
            nickname,
            playerIndex,
            count: sorted.length,
            min: sorted[0],
            q1: quantile(sorted, 0.25),
            median: quantile(sorted, 0.5),
            q3: quantile(sorted, 0.75),
            max: sorted[sorted.length - 1]
        }
    })).filter(Boolean)
})
const hasDistribution = computed(() => rows.value.length > 0)
const maxTime = computed(() => Math.max(0, ...rows.value.map(row => row.max)))
const medianHalfWidth = computed(() => maxTime.value * 0.004)

const chartInstance = ref(null)
const runnerHeadImages = ref({})
let imageLoadGeneration = 0

watch(
    () => props.nicknames.join('\u0000'),
    () => {
        const generation = ++imageLoadGeneration
        runnerHeadImages.value = {}
        props.nicknames.forEach(nickname => {
            if (!nickname) return
            const image = new Image()
            image.onload = () => {
                if (generation !== imageLoadGeneration) return
                runnerHeadImages.value = { ...runnerHeadImages.value, [nickname]: image }
                chartInstance.value?.chart?.draw()
            }
            image.src = getRunnerHeadUrl(nickname)
        })
    },
    { immediate: true }
)

const runnerHeadAxisPlugin = {
    id: 'runner-head-axis',
    afterDraw(chart) {
        const yScale = chart.scales.y
        if (!yScale) return
        rows.value.forEach((row, index) => {
            const image = runnerHeadImages.value[row.nickname]
            const bar = chart.getDatasetMeta(1).data[index]
            if (!bar) return
            const size = 14
            const centerY = bar.getCenterPoint().y
            chart.ctx.save()
            chart.ctx.font = '12px Outfit, sans-serif'
            chart.ctx.fillStyle = '#a1a1aa'
            chart.ctx.textAlign = 'left'
            chart.ctx.textBaseline = 'middle'
            const labelWidth = chart.ctx.measureText(row.label).width
            const labelX = yScale.right - size - 8 - labelWidth - 8
            if (image?.complete && image.naturalWidth) {
                chart.ctx.drawImage(image, labelX, centerY - size / 2, size, size)
            }
            chart.ctx.fillText(row.label, labelX + size + 8, centerY)
            chart.ctx.restore()
        })
    }
}

const chartData = computed(() => {
    const pick = build => rows.value.map(row => build(row))
    return {
        labels: rows.value.map(row => row.label),
        datasets: [
            {
                label: 'Median',
                data: pick(row => [row.median - medianHalfWidth.value, row.median + medianHalfWidth.value]),
                backgroundColor: rows.value.map(row => row.playerIndex === 1 ? '#27AE60' : '#ffffff'),
                barThickness: 22,
                grouped: false,
                order: 0
            },
            {
                label: 'Middle 50%',
                data: pick(row => [row.q1, row.q3]),
                backgroundColor: rows.value.map(row => row.color),
                borderColor: rows.value.map(row => row.color),
                borderWidth: 1,
                barThickness: 18,
                grouped: false,
                order: 1
            },
            {
                label: 'Range',
                data: pick(row => [row.min, row.max]),
                backgroundColor: '#71717a',
                barThickness: 3,
                grouped: false,
                order: 2
            }
        ]
    }
})

const minuteTickStep = computed(() => {
    const maxMinutes = maxTime.value / 60000
    const targetStep = maxMinutes / 5
    if (targetStep <= 1) return 60000

    const magnitude = 10 ** Math.floor(Math.log10(targetStep))
    const normalizedStep = targetStep / magnitude
    const niceStep = normalizedStep <= 1 ? 1 : normalizedStep <= 2 ? 2 : normalizedStep <= 5 ? 5 : 10
    return niceStep * magnitude * 60000
})

const tooltip = ref(null)
const tooltipElement = ref(null)
let tooltipUpdate = 0

async function renderTooltip({ chart, tooltip: chartTooltip }) {
    const update = ++tooltipUpdate
    const dataPoint = chartTooltip.dataPoints?.[0]
    if (!chartTooltip.opacity || !dataPoint) {
        tooltip.value = null
        return
    }

    const point = chart.getDatasetMeta(0).data[dataPoint.dataIndex].getCenterPoint()
    tooltip.value = { row: rows.value[dataPoint.dataIndex], left: 0, top: 0, positioned: false }
    await nextTick()
    if (update !== tooltipUpdate || !tooltipElement.value) return

    const { width, height } = tooltipElement.value.getBoundingClientRect()
    const gap = 7
    tooltip.value = {
        ...tooltip.value,
        left: Math.max(0, Math.min(point.x - width / 2, chart.width - width)),
        top: Math.max(0, Math.min(
            point.y >= height + gap ? point.y - height - gap : point.y + gap,
            chart.height - height
        )),
        positioned: true
    }
}

const chartOptions = computed(() => ({
    indexAxis: 'y',
    responsive: true,
    maintainAspectRatio: false,
    font: { family: 'Outfit, sans-serif' },
    interaction: { mode: 'nearest', axis: 'xy', intersect: true },
    plugins: {
        legend: { display: false },
        datalabels: { display: false },
        tooltip: {
            enabled: false,
            external: renderTooltip,
            mode: 'nearest',
            intersect: true,
            filter: item => item.datasetIndex === 1 || item.datasetIndex === 2
        }
    },
    scales: {
        x: {
            beginAtZero: true,
            ticks: {
                color: '#71717a',
                maxTicksLimit: 6,
                stepSize: minuteTickStep.value,
                font: { family: 'Outfit, sans-serif', size: 12 },
                callback: value => !hasDistribution.value && value > 0 ? '' : formatDuration(value)
            },
            grid: {
                color: context => !hasDistribution.value && context.tick.value > 0
                    ? 'transparent'
                    : 'rgba(255, 255, 255, 0.06)'
            },
            border: { display: false }
        },
        y: {
            afterFit: scale => {
                scale.width = 112
            },
            ticks: { display: false },
            grid: { display: false },
            border: { display: false }
        }
    }
}))
</script>

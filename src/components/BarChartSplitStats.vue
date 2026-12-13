<template>
    <div class="relative h-64 sm:h-72">
        <Bar :data="chartData" :options="chartOptions" />
        <PlayerStatsTooltip
            v-if="tooltip.visible"
            :split-name="tooltip.splitName"
            :split="tooltip.split"
            :comparison-rows="tooltip.comparisonRows"
            :conversion="tooltip.conversion"
            :show-timings="false"
            :x="tooltip.x"
            :y="tooltip.y"
            :align-right="tooltip.alignRight"
            :align-center="tooltip.alignCenter"
            :anchor-to-point="true"
            :place-below="tooltip.placeBelow"
        />
    </div>
</template>

<script setup>
import { computed, ref } from 'vue'
import { Bar } from 'vue-chartjs'
import { Chart as ChartJS, Title, Tooltip, Legend, BarElement, CategoryScale, LinearScale, LineController, LineElement, PointElement } from 'chart.js'
import ChartDataLabels from 'chartjs-plugin-datalabels'
import PlayerStatsTooltip from '@/components/PlayerStatsTooltip.vue'
import { getSplitColor } from '@/utils/splitColors.js'

ChartJS.register(Title, Tooltip, Legend, BarElement, CategoryScale, LinearScale, LineController, LineElement, PointElement, ChartDataLabels)

Tooltip.positioners.barTopAware = function (items) {
    const activeItem = items.find(item =>
        this.chart.data.datasets[item.datasetIndex]?.label === 'Completion hitbox'
    ) ?? items[0]
    const element = activeItem?.element
    if (!element) return false

    const point = element.tooltipPosition()
    // Keep the multi-line tooltip above the bar unless there is not enough plot area.
    const hasRoomAbove = point.y - this.chart.chartArea.top >= 90
    const isLastBar = activeItem.index === this.chart.data.labels.length - 1
    return {
        ...point,
        xAlign: isLastBar ? 'right' : undefined,
        yAlign: isLastBar ? 'bottom' : hasRoomAbove ? 'bottom' : 'top'
    }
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

const tooltip = ref({
    visible: false,
    x: 0,
    y: 0,
    splitName: '',
    split: null,
    alignRight: false,
    alignCenter: false,
    placeBelow: false,
    conversion: null
})

function renderTooltip({ chart, tooltip: chartTooltip }) {
    const dataPoint = chartTooltip.dataPoints?.find(item => item.dataset.label === 'Completion hitbox')
        ?? chartTooltip.dataPoints?.[0]
    if (!chartTooltip.opacity || !dataPoint) {
        tooltip.value = { ...tooltip.value, visible: false }
        return
    }

    const { x, y } = dataPoint.element.tooltipPosition()
    const isFirstBar = dataPoint.dataIndex === 0
    const isLastBar = dataPoint.dataIndex === chart.data.labels.length - 1
    const hasRoomAbove = y - chart.chartArea.top >= 90
    const isCompletion = dataPoint.label === 'Completion'
    const splitIndex = splitKeys.indexOf(dataPoint.label.toLowerCase())
    const splitStats = isCompletion ? props.advancedData.completionStats : props.advancedData.data[dataPoint.label.toLowerCase()]
    const previousSplitStats = isCompletion
        ? props.advancedData.data.credits
        : splitIndex > 0
            ? props.advancedData.data[splitKeys[splitIndex - 1]]
            : null
    const comparisonRows = props.comparisonData
        ? [props.advancedData, props.comparisonData].map(player => {
            const playerSplitStats = isCompletion
                ? player.completionStats
                : player.data?.[dataPoint.label.toLowerCase()]
            const previousStats = isCompletion
                ? player.data?.credits
                : splitIndex > 0
                    ? player.data?.[splitKeys[splitIndex - 1]]
                    : null
            const count = isCompletion ? player.completionCount : playerSplitStats?.counter
            return {
                nickname: player.nickname,
                lines: [
                    {
                        label: 'Runs',
                        value: Number.isFinite(count) ? `${count} runs` : 'No data',
                        rank: playerSplitStats?.lbCounter ?? null
                    },
                    ...(isCompletion || splitIndex > 0 ? [{
                        label: 'Conversion',
                        value: previousStats?.counter > 0 && playerSplitStats?.counter !== undefined
                            ? `${(playerSplitStats.counter / previousStats.counter * 100).toFixed(1)}%`
                            : '—',
                        rank: playerSplitStats?.lbConversion ?? null
                    }] : [])
                ]
            }
        })
        : []
    tooltip.value = {
        visible: true,
        x,
        y,
        alignRight: isLastBar,
        alignCenter: !isFirstBar && !isLastBar,
        placeBelow: !hasRoomAbove,
        splitName: dataPoint.label,
        split: splitStats,
        comparisonRows,
        conversion: isCompletion || splitIndex > 0 ? {
            rate: previousSplitStats?.counter > 0
                ? splitStats.counter / previousSplitStats.counter * 100
                : undefined,
            rank: splitStats.lbConversion
        } : null
    }
}

const splits = ['Nether', 'Bastion', 'Fortress', 'Stronghold', 'End', 'Elytra', 'Credits']
const splitKeys = ['nether', 'bastion', 'fortress', 'stronghold', 'end', 'elytra', 'credits']
const splitColors = splitKeys.map(getSplitColor)
const completionColor = getSplitColor('finish')
const hasCompletions = computed(() =>
    [props.advancedData, props.comparisonData].some(player =>
        Number.isFinite(player?.completionCount) && player.completionCount > 0
    )
)
const chartData = computed(() => {
    const labels = hasCompletions.value ? [...splits, 'Completion'] : splits
    if (props.comparisonData) {
        return {
            labels,
            datasets: [
                ...[props.advancedData, props.comparisonData].map((player, index) => ({
                    label: player.nickname,
                    data: [
                        ...splitKeys.map(split => player.data[split].counter),
                        ...(hasCompletions.value ? [player.completionCount ?? 0] : [])
                    ],
                    backgroundColor: context => Number.isFinite(context.raw) && context.raw > 0
                        ? (context.dataIndex < splitColors.length ? splitColors[context.dataIndex] : completionColor)
                        : 'transparent',
                    borderColor: '#151517',
                    borderWidth: index === 0 ? { right: 1 } : { left: 1 },
                    barThickness: 18
                })),
                ...(hasCompletions.value ? [props.advancedData, props.comparisonData].map(player => ({
                    type: 'line',
                    label: 'Completion hitbox',
                    data: [...splitKeys.map(() => null), player.completionCount ?? 0],
                    showLine: false,
                    pointRadius: 1,
                    pointHoverRadius: 1,
                    pointHitRadius: 24,
                    pointBackgroundColor: 'rgba(0, 0, 0, 0)',
                    pointBorderColor: 'rgba(0, 0, 0, 0)',
                    borderWidth: 0,
                    datalabels: { display: false }
                })) : [])
            ]
        }
    }

    return {
        labels,
        datasets: [
            {
                data: [
                    ...splitKeys.map(split => props.advancedData.data[split].counter),
                    ...(hasCompletions.value ? [props.advancedData.completionCount] : [])
                ],
                backgroundColor: context => Number.isFinite(context.raw) && context.raw > 0
                    ? (context.dataIndex < splitColors.length ? splitColors[context.dataIndex] : completionColor)
                    : 'transparent',
                borderWidth: 0,
                barThickness: 32
            },
            ...(hasCompletions.value ? [{
            type: 'line',
            label: 'Completion hitbox',
            data: [...splitKeys.map(() => null), props.advancedData.completionCount],
            showLine: false,
            pointRadius: 1,
            pointHoverRadius: 1,
            pointHitRadius: 24,
            pointBackgroundColor: 'rgba(0, 0, 0, 0)',
            pointBorderColor: 'rgba(0, 0, 0, 0)',
            borderWidth: 0,
            datalabels: { display: false }
        }] : [])
        ]
    }
})

const hasData = computed(() => chartData.value.datasets.some(dataset =>
    dataset.data.some(value => Number.isFinite(value) && value > 0)
))

const chartOptions = computed(() => ({
    responsive: true,
    maintainAspectRatio: false,
    animation: {
        duration: 800,
        easing: 'easeOutQuart',
        delay: context => context.type === 'data'
            ? context.dataIndex * 30
            : 0
    },
    font: { family: 'Outfit, sans-serif' },
    plugins: {
        legend: {
            display: false
        },
        title: {
            display: false
        },
        datalabels: {
            color: context => props.comparisonData && context.datasetIndex === 1 ? '#27AE60' : '#fff',
            clip: false,
            anchor: 'center',
            align: 'center',
            display: context => Number.isFinite(context.dataset.data[context.dataIndex]) && context.dataset.data[context.dataIndex] > 0,
            font: {
                weight: 'bold',
                family: 'Outfit, sans-serif',
                size: 12
            },
        },
        tooltip: {
            enabled: false,
            external: renderTooltip,
            mode: 'index',
            intersect: true,
            position: 'barTopAware',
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
            ticks: {
                color: '#71717a',
                precision: 0,
                font: { family: 'Outfit, sans-serif', size: 13 },
                callback: value => !hasData.value && value > 0 ? '' : value
            },
            afterFit: scale => {
                scale.width = Math.max(scale.width, 48)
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
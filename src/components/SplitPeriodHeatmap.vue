<template>
    <div class="font-primary">
        <div class="overflow-x-auto">
            <table class="w-full min-w-[32rem] border-separate border-spacing-1 text-center text-xs">
                <thead>
                    <tr>
                        <th scope="col" class="px-2 py-2 text-left font-medium text-zinc-500"></th>
                        <th v-for="period in periods" :key="period.key" scope="col" class="px-2 py-2 font-medium text-zinc-400">
                            {{ period.label }}
                        </th>
                    </tr>
                </thead>
                <tbody>
                    <tr v-for="row in heatmapRows" :key="row.key">
                        <th scope="row" class="whitespace-nowrap px-2 py-2 text-left font-medium text-zinc-400">
                            {{ row.label }}
                        </th>
                        <td
                            v-for="cell in row.cells"
                            :key="cell.period.key"
                            class="border border-white/5 px-2 py-2 font-medium tabular-nums text-zinc-100"
                            :style="{ backgroundColor: cell.color }"
                            :aria-label="`${row.label}, ${cell.period.label}: ${formatMsToMinSec(cell.value) || 'no data'}`"
                            :title="`${row.label} · ${cell.period.label}: ${formatMsToMinSec(cell.value) || 'No data'}`"
                        >
                            {{ formatMsToMinSec(cell.value) || '—' }}
                        </td>
                    </tr>
                </tbody>
            </table>
        </div>
        <div class="mt-4 flex items-center justify-end gap-3 text-xs text-zinc-500">
            <div class="flex items-center gap-2">
                <span class="text-xs leading-none">Faster</span>
                <span class="h-2.5 w-20" style="background: linear-gradient(to right, #166534, #854d0e, #9f1239)" aria-hidden="true"></span>
                <span class="text-xs leading-none">Slower</span>
            </div>
            <span class="text-xs leading-none">*Relative within each split</span>
        </div>
    </div>
</template>

<script setup>
import { computed } from 'vue'

const props = defineProps({
    checkpointData: {
        type: Object,
        required: true
    }
})

const periods = [
    { label: '24 hours', key: 'avg1d' },
    { label: '7 Days', key: 'avg7d' },
    { label: '30 Days', key: 'avg30d' },
    { label: 'All Time', key: 'avgAT' }
]
const splits = [
    { label: 'Overworld', key: 'nether' },
    { label: 'Nether', key: 'bastion' },
    { label: 'Bastion', key: 'fortress' },
    { label: 'Fortress', key: 'stronghold' },
    { label: 'Stronghold', key: 'end' },
    { label: 'End', key: 'elytra' },
    { label: 'Outer End', key: 'credits' }
]
const colorStops = [[22, 101, 52], [133, 77, 14], [159, 18, 57]]

const heatmapRows = computed(() => splits.map(split => {
    const values = periods.map(period => props.checkpointData[split.key]?.[period.key])
    const availableValues = values.filter(Number.isFinite)
    const min = availableValues.length ? Math.min(...availableValues) : 0
    const max = availableValues.length ? Math.max(...availableValues) : 0

    return {
        ...split,
        cells: periods.map((period, index) => {
            const value = values[index]
            if (!Number.isFinite(value)) return { period, value, color: 'rgba(255, 255, 255, 0.04)' }

            const ratio = min === max ? 0.5 : (value - min) / (max - min)
            const scaledRatio = ratio * (colorStops.length - 1)
            const lowerStopIndex = Math.floor(scaledRatio)
            const upperStopIndex = Math.min(lowerStopIndex + 1, colorStops.length - 1)
            const stopRatio = scaledRatio - lowerStopIndex
            const color = colorStops[lowerStopIndex].map((channel, colorIndex) =>
                Math.round(channel + (colorStops[upperStopIndex][colorIndex] - channel) * stopRatio)
            )

            return { period, value, color: `rgb(${color.join(', ')})` }
        })
    }
}))

function formatMsToMinSec(ms) {
    if (!Number.isFinite(ms)) return ''
    const minutes = Math.floor(ms / 60000)
    const seconds = Math.floor((ms % 60000) / 1000)
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
}
</script>

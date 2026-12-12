<template>
    <div
        class="pointer-events-none absolute z-10 w-max whitespace-nowrap border border-white/15 bg-[#101011] px-3 py-2 text-xs text-white shadow-lg"
        :style="{ left: `${props.x}px`, top: `${props.y}px`, transform: tooltipTransform }"
        role="tooltip"
    >
        <template v-if="props.comparisonRows?.length">
            <div>{{ props.splitName }}</div>
            <div
                v-for="player in props.comparisonRows"
                :key="player.nickname"
                class="mt-1 flex items-center gap-2"
            >
                <img
                    :src="getRunnerHeadUrl(player.nickname)"
                    :alt="`${player.nickname} runner head`"
                    class="h-5 w-5 shrink-0 border border-white/10 object-cover"
                />
                <div>
                    <div v-for="(line, index) in player.lines" :key="index">
                        {{ line.label }}: <span class="text-[#27AE60]">{{ line.value }}</span><template v-if="line.rank !== undefined"> ({{ formatRank(line.rank) }})</template>
                    </div>
                </div>
            </div>
        </template>
        <template v-else-if="props.rankOnly">
            <div>{{ props.splitName }}</div>
            <div v-if="props.metric === 'average'">
                Average: <span class="text-[#27AE60]">{{ formatRank(props.split.lbAvg) }}</span>
            </div>
            <div v-else>
                Fastest: <span class="text-[#27AE60]">{{ formatRank(props.split.lbFastest) }}</span>
            </div>
        </template>
        <template v-else>
            <div>
                <template v-if="props.showCounter">
                    {{ props.splitName }}: <span class="text-[#27AE60]">{{ props.split.counter }}</span> runs ({{ formatRank(props.split.lbCounter) }})
                </template>
                <template v-else>{{ props.splitName }}</template>
            </div>
            <div v-if="props.showTimings && (!props.metric || props.metric === 'average')">
                Average: <span class="text-[#27AE60]">{{ formatMsToMinSec(props.split.avg) }}</span> ({{ formatRank(props.split.lbAvg) }})
            </div>
            <div v-if="props.showTimings && (!props.metric || props.metric === 'fastest')">
                Fastest: <span class="text-[#27AE60]">{{ formatMsToMinSec(props.split.fastest) }}</span> ({{ formatRank(props.split.lbFastest) }})
            </div>
            <div v-if="props.showConversion && props.conversion">
                Conversion: <span class="text-[#27AE60]">{{ formatConversion(props.conversion.rate) }}</span> ({{ formatRank(props.conversion.rank) }})
            </div>
        </template>
    </div>
</template>

<script setup>
import { computed } from 'vue'
import { getRunnerHeadUrl } from '@/services/playerService.js'

const props = defineProps({
    splitName: {
        type: String,
        required: true
    },
    split: {
        type: Object,
        default: null
    },
    comparisonRows: {
        type: Array,
        default: () => []
    },
    metric: {
        type: String,
        default: ''
    },
    rankOnly: {
        type: Boolean,
        default: false
    },
    showCounter: {
        type: Boolean,
        default: true
    },
    showTimings: {
        type: Boolean,
        default: true
    },
    showConversion: {
        type: Boolean,
        default: true
    },
    conversion: {
        type: Object,
        default: null
    },
    x: {
        type: Number,
        required: true
    },
    y: {
        type: Number,
        required: true
    },
    alignRight: {
        type: Boolean,
        default: false
    },
    alignCenter: {
        type: Boolean,
        default: false
    },
    anchorToPoint: {
        type: Boolean,
        default: false
    },
    centerVertically: {
        type: Boolean,
        default: false
    },
    placeBelow: {
        type: Boolean,
        default: false
    }
})

const tooltipTransform = computed(() => {
    const transforms = []
    if (props.alignCenter) transforms.push('translateX(-50%)')
    else if (props.alignRight) transforms.push('translateX(-100%)')
    if (props.centerVertically) transforms.push('translateY(-50%)')
    else if (props.anchorToPoint && !props.placeBelow) transforms.push('translateY(-100%)')
    return transforms.length ? transforms.join(' ') : undefined
})

function formatRank(rank) {
    return rank == null ? '-' : `#${rank}`
}

function formatConversion(rate) {
    return Number.isFinite(rate) ? `${rate.toFixed(1)}%` : '—'
}

function formatMsToMinSec(ms) {
    if (!Number.isFinite(ms)) return ''
    const totalSeconds = Math.floor(ms / 1000)
    const hours = Math.floor(totalSeconds / 3600)
    const minutes = Math.floor((totalSeconds % 3600) / 60)
    const seconds = totalSeconds % 60
    if (hours > 0) return `${hours}:${minutes.toString().padStart(2, '0')}:${seconds.toString().padStart(2, '0')}`
    return `${minutes}:${seconds.toString().padStart(2, '0')}`
}
</script>

<template>
    <section class="flex min-h-[calc(100vh-5rem)] items-start justify-center px-5 py-8 sm:px-8 lg:py-10">
        <div class="relative w-full max-w-2xl" @focusin="isSearchFocused = true" @focusout="handleSearchFocusOut">
            <img src="@/assets/logo_only.png" alt="Graaph" class="mx-auto mb-7 h-20 w-auto sm:h-24" />
            <h1 class="text-center text-3xl font-semibold tracking-tight text-white sm:text-4xl">
                PLAYER STATS
            </h1>
            <form role="search" autocomplete="off" class="mt-20 w-full" @submit.prevent="goToPlayer">
                <p class="mb-2 text-left text-sm text-zinc-400 sm:text-base">
                    Enter a mc runner name to explore their statistics
                </p>
                <label for="player-search" class="sr-only">Minecraft username</label>
                <div class="flex border border-white/15 bg-[#151517] p-1.5 transition-colors focus-within:border-primarry">
                    <div class="flex min-w-0 flex-1 items-center gap-3 pl-3 sm:pl-4">
                        <svg aria-hidden="true" class="h-5 w-5 shrink-0 text-zinc-500" viewBox="0 0 24 24" fill="none">
                            <circle cx="10.8" cy="10.8" r="6.8" stroke="currentColor" stroke-width="1.7" />
                            <path d="m16 16 4.2 4.2" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                        </svg>
                        <input
                            id="player-search"
                            v-model="playerId"
                            autocomplete="off"
                            class="h-12 min-w-0 flex-1 bg-transparent text-base text-white outline-none placeholder:text-zinc-600"
                            placeholder="username"
                            type="search"
                        />
                    </div>
                    <button
                        class="inline-flex h-12 shrink-0 items-center gap-2 bg-primarry px-4 text-sm font-semibold text-white transition-colors hover:brightness-110 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry disabled:cursor-not-allowed disabled:opacity-40 sm:px-5"
                        :style="{ '--hover-color': 'var(--color-primarry)' }"
                        :disabled="!playerId.trim()"
                        type="submit"
                    >
                        Search
                        <svg aria-hidden="true" class="h-4 w-4" viewBox="0 0 20 20" fill="none">
                            <path d="M4 10h12m-5-5 5 5-5 5" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" />
                        </svg>
                    </button>
                </div>
            </form>

            <div
                v-if="isSearchFocused && (historyError || filteredRecentPlayers.length)"
                class="absolute inset-x-0 top-full z-20 mt-2 border border-white/10 bg-[#151517] shadow-xl shadow-black/30"
            >
                <p v-if="historyError" class="border-b border-red-900/60 px-4 py-3 text-sm text-red-200" role="alert">
                    {{ historyError }}
                </p>
                <template v-if="filteredRecentPlayers.length">
                    <h2 class="border-b border-white/10 px-4 py-3 text-xs font-medium uppercase tracking-[0.14em] text-zinc-500">
                        Recent players
                    </h2>
                    <ul class="search-history-scrollbar max-h-64 overflow-x-hidden overflow-y-auto">
                        <li v-for="player in filteredRecentPlayers" :key="player" class="border-b border-white/[0.06] last:border-b-0">
                            <router-link
                                :to="{ name: 'PlayerStats', params: { id: player } }"
                                @click="saveRecentPlayer(player)"
                                class="flex min-w-0 items-center gap-3 px-4 py-2.5 text-sm text-zinc-300 transition hover:bg-white/[0.03] hover:text-white focus-visible:bg-white/[0.03] focus-visible:outline-none"
                            >
                                <img
                                    :src="getRunnerHeadUrl(player)"
                                    :alt="`${player} runner head`"
                                    class="h-8 w-8 shrink-0 border border-white/10 object-cover"
                                />
                                <span class="truncate">{{ player }}</span>
                            </router-link>
                        </li>
                    </ul>
                </template>
            </div>
        </div>
    </section>
</template>

<script setup>
import { computed, onMounted, ref } from 'vue'
import { useRouter } from 'vue-router'
import { getRunnerHeadUrl } from '@/services/playerService.js'
import { loadRecentPlayers as readRecentPlayers, saveRecentPlayer as persistRecentPlayer } from '@/services/recentPlayerSearches.js'

const router = useRouter()
const playerId = ref('')
const recentPlayers = ref([])
const filteredRecentPlayers = computed(() => {
    const query = playerId.value.trim().toLowerCase()
    return query
        ? recentPlayers.value.filter(player => player.toLowerCase().includes(query))
        : recentPlayers.value
})
const isSearchFocused = ref(false)
const historyError = ref('')

function loadRecentPlayers() {
    try {
        recentPlayers.value = readRecentPlayers()
    } catch (error) {
        console.error('Unable to load recent player searches:', error)
        historyError.value = 'Unable to load recent player searches from this browser.'
    }
}

function saveRecentPlayer(name) {
    try {
        recentPlayers.value = persistRecentPlayer(name, recentPlayers.value)
        historyError.value = ''
    } catch (error) {
        console.error('Unable to save recent player searches:', error)
        historyError.value = 'Unable to save recent player searches in this browser.'
    }
}

function goToPlayer() {
    const name = playerId.value.trim()
    if (!name) return

    saveRecentPlayer(name)
    router.push({ name: 'PlayerStats', params: { id: name } })
}

function handleSearchFocusOut(event) {
    if (!event.currentTarget.contains(event.relatedTarget)) {
        isSearchFocused.value = false
    }
}

onMounted(loadRecentPlayers)
</script>


<template>
    <header class="fixed inset-x-0 top-0 z-50 border-b border-white/10 bg-[#101011] text-white" @keydown.esc="closeMobileMenu">
        <div class="mobile-header relative mx-auto flex h-16 max-w-7xl items-center justify-between gap-4 px-4 sm:px-8">
            <router-link to="/" class="logo-link shrink-0" aria-label="Graaph - Accueil">
                <img src="@/assets/logo.png" alt="Graaph" class="h-7 w-auto sm:h-8" />
            </router-link>

            <button
                type="button"
                class="inline-flex h-11 w-11 items-center justify-center text-zinc-300 transition hover:text-white focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primarry sm:hidden"
                :aria-expanded="mobileMenuOpen"
                aria-controls="primary-navigation"
                :aria-label="mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'"
                @click="mobileMenuOpen = !mobileMenuOpen"
            >
                <svg v-if="!mobileMenuOpen" aria-hidden="true" class="h-6 w-6" viewBox="0 0 24 24" fill="none">
                    <path d="M4 6h16M4 12h16M4 18h16" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                </svg>
                <svg v-else aria-hidden="true" class="h-6 w-6" viewBox="0 0 24 24" fill="none">
                    <path d="m6 6 12 12M18 6 6 18" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" />
                </svg>
            </button>

            <nav
                id="primary-navigation"
                aria-label="Main navigation"
                class="mobile-navigation"
                :class="mobileMenuOpen ? 'flex' : 'hidden sm:flex'"
            >
                <router-link to="/stats" class="nav-link" @click="closeMobileMenu">STATS</router-link>
                <router-link to="/player" class="nav-link" :class="{ 'active-link': isPlayerPage }" @click="closeMobileMenu">PLAYER</router-link>
                <router-link to="/versus" class="nav-link" :class="{ 'active-link': isVersusPage }" @click="closeMobileMenu">VERSUS</router-link>
                <router-link to="/leaderboard" class="nav-link" @click="closeMobileMenu">LEADERBOARD</router-link>
                <router-link to="/about" class="nav-link" @click="closeMobileMenu">ABOUT</router-link>
            </nav>
        </div>
    </header>
</template>

<script setup>
import { computed, ref, watch } from 'vue'
import { useRoute } from 'vue-router'

const route = useRoute()
const mobileMenuOpen = ref(false)
const isPlayerPage = computed(() => route.path === '/player' || route.path.startsWith('/player/'))
const isVersusPage = computed(() => route.path === '/versus' || route.path.startsWith('/versus/'))

function closeMobileMenu() {
    mobileMenuOpen.value = false
}

watch(() => route.fullPath, closeMobileMenu)
</script>

<style scoped>
.mobile-navigation {
    position: absolute;
    top: 100%;
    right: 0;
    left: 0;
    flex-direction: column;
    border-bottom: 1px solid rgb(255 255 255 / 0.1);
    background: #101011;
    padding: 0.5rem 1rem;
    box-shadow: 0 12px 24px rgb(0 0 0 / 0.25);
}

.nav-link {
    border-bottom: 2px solid transparent;
    color: #a1a1aa;
    font-size: 0.75rem;
    font-weight: 500;
    letter-spacing: 0.14em;
    padding: 1.25rem 0.4rem;
    transition: color 150ms ease, border-color 150ms ease;
}

.mobile-navigation .nav-link {
    min-height: 2.75rem;
    padding: 0.75rem 0.5rem;
}

.logo-link img {
    transition: transform 180ms ease;
}

.logo-link:hover img {
    transform: translateX(3px);
}

.logo-link:active img {
    transform: scale(0.96);
}

.logo-link:focus-visible {
    outline: 2px solid #27ae60;
    outline-offset: 4px;
}

.nav-link:hover {
    border-color: rgb(255 255 255 / 0.3);
    color: white;
}

.nav-link:focus-visible {
    outline: 2px solid #27ae60;
    outline-offset: -2px;
}

.active-link {
    border-color: #27ae60;
    color: #27ae60;
}

@media (max-width: 639px) {
    .mobile-navigation .active-link {
        border-color: transparent;
        color: #27ae60;
        text-decoration-color: #27ae60;
        text-decoration-line: underline;
        text-decoration-thickness: 2px;
        text-underline-offset: 0.35em;
    }
}

@media (prefers-reduced-motion: reduce) {
    .logo-link img {
        transition: none;
    }
}

@media (min-width: 640px) {
    .mobile-navigation {
        position: static;
        flex-direction: row;
        align-items: center;
        gap: 0.5rem;
        border: 0;
        background: transparent;
        padding: 0;
        box-shadow: none;
    }

    .nav-link {
        padding-right: 0.75rem;
        padding-left: 0.75rem;
    }

    .mobile-navigation .nav-link {
        min-height: auto;
        padding-top: 1.25rem;
        padding-bottom: 1.25rem;
    }
}
</style>
import { createRouter, createWebHistory } from 'vue-router'
import HomePage from '@/views/HomePage.vue'
import PlayerHome from '@/views/PlayerHome.vue'
import PlayerStats from '@/views/PlayerStats.vue'
import PlayerRuns from '@/views/PlayerRuns.vue'
import Completions from '@/views/Completions.vue'
import VersusPage from '@/views/VersusPage.vue'
import LeaderBoardPage from '@/views/LeaderBoardPage.vue'
import AboutPage from '@/views/AboutPage.vue'
import StatsPage from '@/views/StatsPage.vue'
import { seoPages } from '@/seoPages.js'
import logoOnlyUrl from '@/assets/logo_only.png'
import { getRunnerHeadUrl } from '@/services/playerService.js'

const routes = [
  {
    path: '/',
    name: 'HomePage',
    component: HomePage,
    meta: seoPages.home
  },
  {
    path: '/player',
    name: 'PlayerHome',
    component: PlayerHome,
    meta: seoPages.player
  },
  {
    path: '/player/:id',
    name: 'PlayerStats',
    component: PlayerStats,
    props: true,
    meta: {
      title: route => `${route.params.id} Stats | Graaph`,
      description: route => `Explore ${route.params.id}'s Minecraft All Advancements leaderboard position, all-time completion records, and split statistics on Graaph.`
    }
  },
  {
    path: '/player/:id/runs',
    name: 'PlayerRuns',
    component: PlayerRuns,
    meta: {
      title: route => `${route.params.id} Runs | Graaph`,
      description: route => `Browse Minecraft All Advancements runs and completion history for ${route.params.id} on Graaph.`
    }
  },
  {
    path: '/completions',
    alias: '/runs',
    name: 'Completions',
    component: Completions,
    meta: seoPages.completions
  },
  {
    path: '/versus',
    name: 'Versus',
    component: VersusPage,
    meta: seoPages.versus
  },
  {
    path: '/versus/:player1/:player2',
    name: 'VersusPlayers',
    component: VersusPage,
    meta: {
      title: route => `${route.params.player1} vs ${route.params.player2} | Graaph`,
      description: route => `Compare ${route.params.player1} and ${route.params.player2} in Minecraft All Advancements with split stats, rankings, and personal-best history on Graaph.`
    }
  },
  {
    path: '/leaderboard',
    name: 'Leaderboard',
    component: LeaderBoardPage,
    meta: seoPages.leaderboard
  },
  {
    path: '/stats',
    name: 'Stats',
    component: StatsPage,
    meta: seoPages.stats
  },
  {
    path: '/about',
    name: 'About',
    component: AboutPage,
    meta: seoPages.about
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  linkActiveClass: 'active-link'
})

const siteUrl = 'https://graaph.run'
let faviconRequest = 0

function getMetaContent(value, route) {
  return typeof value === 'function' ? value(route) : value
}

function setMeta(selector, attribute, value) {
  let element = document.head.querySelector(selector)
  if (!element) {
    element = document.createElement('meta')
    document.head.appendChild(element)
  }
  element.setAttribute(attribute, value)
}

function setFavicon(href) {
  let icon = document.head.querySelector('link[rel="icon"]')
  if (!icon) {
    icon = document.createElement('link')
    icon.rel = 'icon'
    icon.type = 'image/png'
    document.head.appendChild(icon)
  }
  icon.href = href
}

function setPlayerFavicon(nickname) {
  const request = ++faviconRequest
  const avatarUrl = getRunnerHeadUrl(nickname)
  const image = new Image()
  image.crossOrigin = 'anonymous'
  image.onload = () => {
    if (request !== faviconRequest) return

    const canvas = document.createElement('canvas')
    canvas.width = 64
    canvas.height = 64
    const context = canvas.getContext('2d')
    if (!context) {
      console.error('Unable to create a canvas context for the player favicon.')
      return
    }

    context.drawImage(image, 0, 0, canvas.width, canvas.height)
    context.strokeStyle = '#27AE60'
    context.lineWidth = 4
    context.strokeRect(2, 2, canvas.width - 4, canvas.height - 4)

    try {
      setFavicon(canvas.toDataURL('image/png'))
    } catch (error) {
      console.error('Unable to create the bordered player favicon:', error)
    }
  }
  image.onerror = () => {
    if (request === faviconRequest) {
      console.error(`Unable to load the runner head for the ${nickname} favicon.`)
    }
  }
  setFavicon(avatarUrl)
  image.src = avatarUrl
}

router.afterEach(to => {
  const title = getMetaContent(to.meta.title, to) || 'Graaph'
  const description = getMetaContent(to.meta.description, to) || ''
  const canonicalPath = to.meta.canonicalPath || to.path
  const canonicalUrl = new URL(canonicalPath, siteUrl).href

  document.title = title
  const playerName = ['PlayerStats', 'PlayerRuns'].includes(to.name)
    ? to.params.id
    : null
  if (playerName) {
    setPlayerFavicon(playerName)
  } else {
    faviconRequest += 1
    setFavicon(logoOnlyUrl)
  }
  setMeta('meta[name="description"]', 'content', description)
  setMeta('meta[property="og:title"]', 'content', title)
  setMeta('meta[property="og:description"]', 'content', description)
  setMeta('meta[property="og:url"]', 'content', canonicalUrl)
  setMeta('meta[name="twitter:title"]', 'content', title)
  setMeta('meta[name="twitter:description"]', 'content', description)

  let canonical = document.head.querySelector('link[rel="canonical"]')
  if (!canonical) {
    canonical = document.createElement('link')
    canonical.rel = 'canonical'
    document.head.appendChild(canonical)
  }
  canonical.href = canonicalUrl
})

export default router
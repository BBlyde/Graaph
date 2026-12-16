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

const routes = [
  {
    path: '/',
    name: 'HomePage',
    component: HomePage
  },
  {
    path: '/player',
    name: 'PlayerHome',
    component: PlayerHome
  },
  {
    path: '/player/:id',
    name: 'PlayerStats',
    component: PlayerStats,
    props: true
  },
  {
    path: '/player/:id/runs',
    name: 'PlayerRuns',
    component: PlayerRuns
  },
  {
    path: '/completions',
    alias: '/runs',
    name: 'Completions',
    component: Completions
  },
  {
    path: '/versus',
    name: 'Versus',
    component: VersusPage
  },
  {
    path: '/versus/:player1/:player2',
    name: 'VersusPlayers',
    component: VersusPage
  },
  {
    path: '/leaderboard',
    name: 'Leaderboard',
    component: LeaderBoardPage
  },
  {
    path: '/stats',
    name: 'Stats',
    component: StatsPage
  },
  {
    path: '/about',
    name: 'About',
    component: AboutPage
  }
]

const router = createRouter({
  history: createWebHistory(),
  routes,
  linkActiveClass: 'active-link'
})

export default router
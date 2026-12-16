export const seoPages = {
  home: {
    title: 'Graaph',
    description: 'Explore Minecraft All Advancements speedrun leaderboards, player statistics, split records, and completion history on Graaph.',
    heading: 'Minecraft All Advancements stats and leaderboards',
    intro: 'Explore Minecraft All Advancements speedrun data in one place, including player statistics, split records, global rankings, and completion history.',
    links: [
      ['/leaderboard', 'Minecraft All Advancements leaderboard'],
      ['/stats', 'Global speedrun statistics'],
      ['/completions', 'Recent run completions'],
      ['/player', 'Search player statistics'],
      ['/versus', 'Compare players']
    ]
  },
  player: {
    title: 'Player Stats | Graaph',
    description: 'Search Minecraft All Advancements runners and explore their speedrun statistics, split rankings, and personal-best history.',
    heading: 'Minecraft All Advancements player statistics',
    intro: 'Search for a Minecraft All Advancements runner to explore their speedrun statistics, split rankings, recent runs, and personal-best history.',
    links: [
      ['/leaderboard', 'Browse the leaderboard'],
      ['/stats', 'Explore global statistics']
    ]
  },
  completions: {
    title: 'Completions | Graaph',
    description: 'Browse recent Minecraft All Advancements speedrun completions, runners, and finish times.',
    heading: 'Minecraft All Advancements runs and completions',
    intro: 'Browse Minecraft All Advancements completion history, including runners and finish times. Open a player profile to explore their statistics and runs.',
    canonicalPath: '/completions',
    links: [
      ['/leaderboard', 'View the All Advancements leaderboard'],
      ['/player', 'Search player statistics']
    ]
  },
  versus: {
    title: 'Versus Stats | Graaph',
    description: 'Compare Minecraft All Advancements runners by split statistics, rankings, and personal-best history.',
    heading: 'Compare Minecraft All Advancements players',
    intro: 'Compare two Minecraft All Advancements runners across split statistics, rankings, run history, and personal-best times.',
    links: [
      ['/leaderboard', 'Find players on the leaderboard'],
      ['/stats', 'Explore global statistics']
    ]
  },
  leaderboard: {
    title: 'Leaderboard | Graaph',
    description: 'View Minecraft 1.16 All Advancements speedrun leaderboards, including solo and co-op runs.',
    heading: 'Minecraft All Advancements leaderboard',
    intro: 'Browse Minecraft 1.16 All Advancements speedrun rankings, including solo and co-op runs, and open runner profiles for more statistics.',
    links: [
      ['/stats', 'Explore global All Advancements statistics'],
      ['/completions', 'Browse recent completions'],
      ['/player', 'Search player statistics']
    ]
  },
  stats: {
    title: 'Statistics | Graaph',
    description: 'Explore global Minecraft All Advancements statistics, including average and fastest splits, completion counts, and conversion rates.',
    heading: 'Minecraft All Advancements speedrun statistics',
    intro: 'Explore global Minecraft All Advancements statistics, with average and fastest split times, completion counts, conversion rates, and rankings.',
    links: [
      ['/leaderboard', 'View the All Advancements leaderboard'],
      ['/completions', 'Browse recent completions']
    ]
  },
  about: {
    title: 'About | Graaph',
    description: 'Learn about Graaph, its Minecraft All Advancements data sources, and how to send feedback.',
    heading: 'About Graaph',
    intro: 'Graaph brings Minecraft All Advancements statistics, leaderboards, player profiles, and run history together. Its data comes from Paceman and community-maintained sources.',
    links: [
      ['/leaderboard', 'Browse the leaderboard'],
      ['/stats', 'Explore global statistics'],
      ['/completions', 'Browse run completions']
    ]
  }
}

export const prerenderPages = [
  { path: '/', page: seoPages.home },
  { path: '/player', page: seoPages.player },
  { path: '/completions', page: seoPages.completions },
  { path: '/versus', page: seoPages.versus },
  { path: '/leaderboard', page: seoPages.leaderboard },
  { path: '/stats', page: seoPages.stats },
  { path: '/about', page: seoPages.about }
]

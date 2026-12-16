import { nextTick, onBeforeUnmount, onMounted, ref } from 'vue'

export function formatRelativeRunDate(value) {
  const minutesAgo = Math.floor((Date.now() - Date.parse(value)) / 60_000)
  if (minutesAgo < 60) return `${Math.max(1, minutesAgo)}m ago`
  if (minutesAgo < 24 * 60) return `${Math.floor(minutesAgo / 60)}h ago`

  const daysAgo = Math.floor(minutesAgo / (24 * 60))
  return formatRelativeDaysAgo(daysAgo)
}

export function formatRelativeDaysAgo(daysAgo) {
  if (daysAgo > 365) {
    const yearsAgo = Math.floor(daysAgo / 365)
    return `${yearsAgo} year${yearsAgo === 1 ? '' : 's'} ago`
  }

  if (daysAgo >= 30) {
    const monthsAgo = Math.floor(daysAgo / 30)
    return `${monthsAgo} month${monthsAgo === 1 ? '' : 's'} ago`
  }

  return `${daysAgo} day${daysAgo === 1 ? '' : 's'} ago`
}

export function formatRunTooltipDate(value) {
  const date = new Date(value)
  const parts = new Intl.DateTimeFormat('en-US', {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    hour: 'numeric',
    minute: '2-digit',
    second: '2-digit'
  }).formatToParts(date)

  return parts.map((part, index) => {
    if (part.type === 'literal' && parts[index - 1]?.type === 'day') {
      return part.value.replace(',', '')
    }
    if (part.type !== 'day') return part.value

    const day = Number(part.value)
    const lastTwoDigits = day % 100
    const suffix = lastTwoDigits >= 11 && lastTwoDigits <= 13
      ? 'th'
      : ({ 1: 'st', 2: 'nd', 3: 'rd' }[day % 10] ?? 'th')
    return `${part.value}${suffix}`
  }).join('')
}

export function useRunDateTooltip() {
  const activeRunDateTooltip = ref(null)
  const runDateTooltipElement = ref(null)
  const runDateTooltipTarget = ref(null)

  function clearRunDateTooltip() {
    activeRunDateTooltip.value = null
    runDateTooltipTarget.value = null
  }

  function updateRunDateTooltipPosition() {
    const target = runDateTooltipTarget.value
    const tooltip = runDateTooltipElement.value
    if (!target || !tooltip || !activeRunDateTooltip.value) return
    if (!target.isConnected) {
      clearRunDateTooltip()
      return
    }

    const anchorRect = target.getBoundingClientRect()
    if (anchorRect.bottom < 0 || anchorRect.top > window.innerHeight) {
      clearRunDateTooltip()
      return
    }

    const tooltipRect = tooltip.getBoundingClientRect()
    const minEdge = 8
    const maxLeft = Math.max(minEdge, window.innerWidth - tooltipRect.width - minEdge)
    const left = Math.min(
      Math.max(anchorRect.left + anchorRect.width / 2 - tooltipRect.width / 2, minEdge),
      maxLeft
    )
    const aboveTop = anchorRect.top - tooltipRect.height - minEdge
    const maxTop = Math.max(minEdge, window.innerHeight - tooltipRect.height - minEdge)
    const top = aboveTop >= minEdge
      ? aboveTop
      : Math.min(anchorRect.bottom + minEdge, maxTop)

    activeRunDateTooltip.value = {
      ...activeRunDateTooltip.value,
      left,
      top,
      positioned: true
    }
  }

  function showRunDateTooltip(value, event, tooltipText = formatRunTooltipDate(value)) {
    runDateTooltipTarget.value = event.currentTarget
    activeRunDateTooltip.value = {
      text: tooltipText,
      left: 0,
      top: 0,
      positioned: false
    }
    nextTick(updateRunDateTooltipPosition)
  }

  function hideRunDateTooltip() {
    const target = runDateTooltipTarget.value
    if (target && (target.matches(':hover') || target === document.activeElement)) return

    clearRunDateTooltip()
  }

  onMounted(() => {
    window.addEventListener('resize', updateRunDateTooltipPosition)
    window.addEventListener('scroll', updateRunDateTooltipPosition, true)
  })

  onBeforeUnmount(() => {
    window.removeEventListener('resize', updateRunDateTooltipPosition)
    window.removeEventListener('scroll', updateRunDateTooltipPosition, true)
  })

  return {
    activeRunDateTooltip,
    runDateTooltipElement,
    showRunDateTooltip,
    hideRunDateTooltip,
    updateRunDateTooltipPosition
  }
}

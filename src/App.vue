<template>
  <DefaultLayout>
    <RouterView></RouterView>
  </DefaultLayout>
  <Analytics />
</template>

<script setup>
import { Analytics } from '@vercel/analytics/vue'
import { RouterView } from 'vue-router';
import DefaultLayout from '@/layouts/DefaultLayout.vue'
import { onBeforeUnmount, onMounted } from 'vue'

let resizeObserver
let mutationObserver
let updateFrame

function updateDocumentScrollState() {
  const documentElement = document.documentElement
  documentElement.classList.toggle(
    'has-document-overflow',
    documentElement.scrollHeight > documentElement.clientHeight
  )
}

function scheduleScrollStateUpdate() {
  if (updateFrame !== undefined) {
    window.cancelAnimationFrame(updateFrame)
  }
  updateFrame = window.requestAnimationFrame(updateDocumentScrollState)
}

onMounted(() => {
  const appRoot = document.getElementById('app')
  if (!appRoot) {
    console.error('Unable to find the app root to determine document overflow.')
    return
  }

  resizeObserver = new ResizeObserver(scheduleScrollStateUpdate)
  resizeObserver.observe(appRoot)

  mutationObserver = new MutationObserver(scheduleScrollStateUpdate)
  mutationObserver.observe(appRoot, { childList: true, characterData: true, subtree: true })

  window.addEventListener('resize', scheduleScrollStateUpdate)
  scheduleScrollStateUpdate()
})

onBeforeUnmount(() => {
  resizeObserver?.disconnect()
  mutationObserver?.disconnect()
  window.removeEventListener('resize', scheduleScrollStateUpdate)
  if (updateFrame !== undefined) {
    window.cancelAnimationFrame(updateFrame)
  }
  document.documentElement.classList.remove('has-document-overflow')
})
</script>
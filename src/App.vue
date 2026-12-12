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
</script>
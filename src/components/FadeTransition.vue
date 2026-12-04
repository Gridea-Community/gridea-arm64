<template>
  <Transition name="gridea-fade" :duration="duration"><slot /></Transition>
</template>
<script lang="ts">
import { defineComponent } from 'vue'
export default defineComponent({
  name: 'FadeTransition',
  props: { duration: { type: Number, default: 100 } },
})
</script>
<style>
.gridea-fade-enter-active,
.gridea-fade-leave-active {
  transition: opacity 100ms ease;
}
.gridea-fade-enter-from,
.gridea-fade-leave-to {
  opacity: 0;
}
</style>

<template>
  <span class="post-tag-list ml-2" @mouseenter="schedule" @mouseleave="leave">
    <i class="ri-hashtag mr-1" aria-hidden="true"></i>
    <span class="first-tag">{{ tags[0] }}</span>
    <span v-if="tags.length > 1" class="tag-total ml-1">{{ $t('articleTagTotal', { count: tags.length }) }}</span>
  </span>
  <Teleport v-if="position" to="body">
    <div class="all-tags" role="tooltip" :style="position" @mouseenter="cancel" @mouseleave="hide" @click.stop>
      <div v-for="(tag, index) in tags" :key="index">{{ tag }}</div>
    </div>
  </Teleport>
</template>

<script setup lang="ts">
import { onBeforeUnmount, shallowRef, type CSSProperties } from 'vue'

defineProps<{ tags: string[] }>()
const position = shallowRef<CSSProperties>()
let timer: number | undefined
function cancel() { window.clearTimeout(timer) }
function hide() {
  cancel()
  position.value = undefined
  window.removeEventListener('scroll', onScroll, true)
  window.removeEventListener('resize', hide)
  window.removeEventListener('keydown', onKey)
}
function onKey(event: KeyboardEvent) {
  if (event.key === 'Escape') hide()
}
function onScroll(event: Event) {
  if (!(event.target instanceof Element && event.target.closest('.all-tags'))) hide()
}
function leave() {
  cancel()
  if (position.value) timer = window.setTimeout(hide, 100)
  else hide()
}
function schedule(event: MouseEvent) {
  cancel()
  const anchor = event.currentTarget as HTMLElement
  // Ignore brief pointer crossings. Measure just once, after the hover settles.
  window.addEventListener('scroll', onScroll, true)
  timer = window.setTimeout(() => {
    const label = anchor.querySelector<HTMLElement>('.first-tag')
    const folded = anchor.querySelector('.tag-total')
    if (!folded && (!label || label.scrollWidth <= label.clientWidth)) {
      hide()
      return
    }
    const rect = anchor.getBoundingClientRect()
    const above = rect.top > window.innerHeight / 2
    position.value = {
      left: Math.max(8, Math.min(rect.left, window.innerWidth - 268)) + 'px',
      [above ? 'bottom' : 'top']: (above ? window.innerHeight - rect.top : rect.bottom) + 4 + 'px',
    }
    window.addEventListener('resize', hide)
    window.addEventListener('keydown', onKey)
  }, 100)
}
onBeforeUnmount(hide)
</script>

<style scoped>
.post-tag-list { flex: 0 1 auto; max-width: 100%; display: inline-flex; min-width: 0; align-items: center; }
.first-tag { overflow: hidden; text-overflow: ellipsis; }
.tag-total { flex: none; }
.all-tags {
  position: fixed;
  z-index: 3300;
  background: rgba(0, 0, 0, .85);
  color: white;
  border-radius: 6px;
  padding: 6px 10px;
  box-sizing: border-box;
  max-width: min(260px, calc(100vw - 16px));
  max-height: 45vh;
  overflow-y: auto;
  overflow-wrap: anywhere;
  line-height: 1.7;
  font-size: 14px;
  transition: none;
  animation: none;
}
html[data-theme='dark'] .all-tags { background: #45454a; }
</style>

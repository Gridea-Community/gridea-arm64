<template>
  <div class="capabilities">
    <div v-for="[icon, label] in items" :key="label">
      <i :class="icon" aria-hidden="true"></i>{{ $t(label) }}
    </div>
  </div>
</template>

<script setup lang="ts">
defineProps<{ items: string[][] }>()
</script>

<style scoped>
.capabilities {
  display: grid;
  grid-template-columns: repeat(auto-fit, minmax(min(100%, 180px), 1fr));
  gap: 14px;
  padding: 16px;
  margin-bottom: 24px;
  border: 1px solid var(--gridea-border, #ddd);
  border-radius: 12px;
}
@media (min-width: 960px) { .capabilities { grid-template-columns: repeat(3, 1fr); } }
.capabilities > div { display: flex; align-items: center; gap: 8px; }
.capabilities i { font-size: 18px; color: var(--gridea-muted, #646468); }
</style>

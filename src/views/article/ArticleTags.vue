<template>
  <a-tooltip placement="bottomLeft" :arrow="false">
    <template #title>
      <div class="all-tags">
        <div v-for="(tag, index) in tags" :key="index">{{ tag }}</div>
      </div>
    </template>
    <span class="post-tag-list ml-2">
      <i class="ri-hashtag mr-1" aria-hidden="true"></i>
      <span class="first-tag">{{ tags[0] }}</span>
      <span v-if="tags.length > 1" class="tag-total ml-1">{{ $t('articleTagTotal', { count: tags.length }) }}</span>
    </span>
  </a-tooltip>
</template>

<script setup lang="ts">
defineProps<{ tags: string[] }>()
</script>

<style scoped>
.post-tag-list { flex: 0 1 auto; max-width: 100%; display: inline-flex; min-width: 0; align-items: center; }
.first-tag { overflow: hidden; text-overflow: ellipsis; }
.tag-total { flex: none; }
.all-tags { max-height: 45vh; overflow-y: auto; overflow-wrap: anywhere; line-height: 1.7; }
</style>

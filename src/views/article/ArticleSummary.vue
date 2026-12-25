<template>
  <div class="flex-1 post-summary">
    <a
      role="button"
      tabindex="0"
      @keydown.enter.prevent="activate($event)"
      @keydown.space.prevent="activate($event)"
      class="post-title block text-base text-gray-700 mb-2"
      >{{ post.data.title }}</a
    >
    <div class="post-meta text-xs flex items-center text-gray-300">
      <div class="text-xs flex items-center mr-2">
        <div
          class="rounded-full w-1 h-1 mr-1"
          :class="{
            'bg-green-500': post.data.published,
            'bg-gray-500': !post.data.published,
          }"
        ></div>
        {{ post.data.published ? $t('published') : $t('draft') }}
      </div>
      <div class="flex items-center">
        <i class="ri-calendar-line mr-1"></i>
        {{ $moment(post.data.date).format('YYYY-MM-DD') }}
      </div>
      <div v-if="category" class="ml-2 article-category" :title="category">
        <i class="mr-1" :class="categoryIcons.get(category) || 'ri-folder-3-line'"></i>{{ category }}
      </div>
      <ArticleTags v-if="post.data.tags?.length" :tags="post.data.tags" />
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed } from 'vue'
import type { IPost } from '@/interfaces/post'
import { categoryName } from '@/helpers/article-options'
import ArticleTags from './ArticleTags.vue'

// Selection changes only affect the row shell, never the date or tag summary.
const props = defineProps<{ post: IPost; categoryIcons: Map<string, string> }>()
const category = computed(() => categoryName(props.post.data.category))
function activate(event: KeyboardEvent) {
  if (!event.repeat && event.currentTarget instanceof HTMLElement) event.currentTarget.click()
}
</script>

<style scoped>
.post-summary { min-width: 0; overflow-wrap: anywhere; }
.post-meta { white-space: nowrap; }
.article-category { flex-shrink: 0; max-width: 160px; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
</style>

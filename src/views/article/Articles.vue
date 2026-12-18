<template>
  <div ref="page" class="articles-page">
    <div class="flex justify-between tool-container">
      <div class="batch-toolbar flex items-center">
        <a-checkbox :checked="!!postList.length && selectedPost.length === postList.length"
          :indeterminate="!!selectedPost.length && selectedPost.length < postList.length"
          :disabled="!postList.length" :aria-label="$t('selectMatches')" :title="$t('selectMatches')"
          @change="selectedPost = $event.target.checked ? [...postList] : []">
          {{ selectedPost.length }} / {{ postList.length }}
        </a-checkbox>
        <template v-if="selectedPost.length">
          <a-button size="small" class="batch-open" @click="batch = emptyBatch(); batchOpen = true">
            <i class="ri-edit-line mr-1"></i>{{ $t('bulkEdit') }}
          </a-button>
          <a-button size="small" type="text" danger :title="$t('batchDelete')" :aria-label="$t('batchDelete')" @click="deleteSelectedPosts">
            <i class="ri-delete-bin-3-line"></i>
          </a-button>
        </template>
      </div>
      <div class="flex items-center">
        <a-input-search
          class="search-input"
          autofocus
          :placeholder="$t('searchArticle')"
          :aria-label="String($t('searchArticle'))"
          allow-clear
          style="width: 200px"
          @search="onSearch"
          v-model:value="keyword"
          @blur="handleSearchInputBlur"
          v-if="searchInputVisible"
        />
        <a-tooltip placement="bottom" :title="$t('searchArticle')">
          <div
            class="op-btn"
            role="button"
            :aria-label="String($t('searchArticle'))"
            tabindex="0"
            @keydown.enter.prevent="activateControl($event)"
            @keydown.space.prevent="activateControl($event)"
            @click="searchInputVisible = true"
            v-if="!keyword && !searchInputVisible"
          >
            <i class="zwicon-search"></i>
          </div>
        </a-tooltip>
        <a-popover :arrow="false" trigger="click" placement="bottomRight" :title="$t('articleFilters')">
          <template #content>
            <div class="article-filters">
              <label>{{ $t('category') }}
                <a-select v-model:value="filters.category" allow-clear show-search :placeholder="$t('allArticles')">
                  <a-select-option value="">{{ $t('uncategorized') }}</a-select-option>
                  <a-select-option v-for="name in categories" :key="name" :value="name">{{ name }} ({{ categoryCounts.get(name) || 0 }})</a-select-option>
                </a-select>
              </label>
              <label>{{ $t('tag') }}
                <a-select v-model:value="filters.tag" allow-clear show-search :placeholder="$t('allArticles')">
                  <a-select-option value="">{{ $t('untagged') }}</a-select-option>
                  <a-select-option v-for="tag in site.tags" :key="tag.name" :value="tag.name">{{ tag.name }}</a-select-option>
                </a-select>
              </label>
              <label>{{ $t('status') }}
                <a-select v-model:value="filters.status" allow-clear :placeholder="$t('allArticles')">
                  <a-select-option value="published">{{ $t('published') }}</a-select-option>
                  <a-select-option value="draft">{{ $t('draft') }}</a-select-option>
                </a-select>
              </label>
              <a-checkbox v-model:checked="filters.hidden">{{ $t('hideInList') }}</a-checkbox>
              <a-checkbox v-model:checked="filters.top">{{ $t('topArticles') }}</a-checkbox>
            </div>
          </template>
          <button type="button" class="op-btn article-filter-button" :class="{ active: filterCount }"
            :aria-label="String($t('articleFilters'))" :title="String($t('articleFilters'))">
            <i class="ri-filter-3-line"></i><span v-if="filterCount">{{ filterCount }}</span>
          </button>
        </a-popover>
        <a-tooltip placement="bottom" :title="$t('newArticle')">
          <div
            class="op-btn"
            role="button"
            :aria-label="String($t('newArticle'))"
            tabindex="0"
            @keydown.enter.prevent="activateControl($event)"
            @keydown.space.prevent="activateControl($event)"
            @click="newArticle"
          >
            <i class="zwicon-plus"></i>
          </div>
        </a-tooltip>
      </div>
    </div>
    <div class="content-container">
      <a-empty v-if="!postList.length && (filterCount || keyword.trim())" :description="$t('noFilteredArticles')" />
      <div class="pb-12">
        <div
          class="post-container flex mb-2 relative cursor-pointer transition-fast hover:bg-gray-100 overflow-hidden"
          v-for="post in currentPostList"
          :key="post.fileName"
          :class="{ 'is-selected': selectedPost.includes(post) }"
          @click="editPost(post)"
        >
          <div class="p-4 flex-1 flex post-body">
            <div class="flex flex-shrink-0 items-center pr-4">
              <input
                type="checkbox"
                class="post-select-checkbox"
                :aria-label="String($t('select')) + ' ' + post.data.title"
                @click.stop
                :checked="selectedPost.includes(post)"
                @change="onSelectChange(post)"
              />
            </div>
            <div class="flex-1 post-summary">
              <a
                role="button"
                tabindex="0"
                @keydown.enter.prevent="activateControl($event)"
                @keydown.space.prevent="activateControl($event)"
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
                <div v-if="categoryName(post.data.category)" class="ml-2 article-category" :title="categoryName(post.data.category)">
                  <i class="mr-1" :class="categoryIcons.get(categoryName(post.data.category)) || 'ri-folder-3-line'"></i>{{ categoryName(post.data.category) }}
                </div>
                <ArticleTags v-if="post.data.tags?.length" :tags="post.data.tags" />
              </div>
            </div>
          </div>

          <img
            alt=""
            v-if="post.data.feature"
            :src="$localURL(post.data.feature)"
            class="feature-img"
          />

          <div class="absolute right-0 top-0 -mt-px -mr-px flex">
            <div
              v-if="post.data.hideInList"
              class="text-xs flex items-center px-2 rounded-b rounded-br-none bg-gray-800 text-white"
            >
              HIDE
            </div>
            <div
              v-if="post.data.isTop"
              class="ml-2 text-xs flex items-center px-2 rounded-b rounded-br-none bg-yellow-400 text-gray-900"
            >
              TOP
            </div>
          </div>
        </div>
      </div>
      <div class="pagination-container py-2" v-if="postList.length > pageSize">
        <a-pagination
          v-model:current="currentPage"
          :pageSize="pageSize"
          :total="postList.length"
          @change="handlePageChanged"
        />
      </div>
    </div>

    <a-modal :open="batchOpen" destroy-on-close :title="$t('bulkEdit') + ' · ' + selectedPost.length"
      :ok-text="$t('save')" :cancel-text="$t('cancel')" :confirm-loading="savingBatch"
      :ok-button-props="{ disabled: !batchReady }" :closable="!savingBatch" :mask-closable="false"
      @cancel="!savingBatch && (batchOpen = false)" @ok="saveBatch">
      <div class="batch-form">
        <label>{{ $t('category') }}
          <a-select v-model:value="batch.action">
            <a-select-option value="keep">{{ $t('batchKeep') }}</a-select-option>
            <a-select-option value="set">{{ $t('batchSet') }}</a-select-option>
            <a-select-option value="clear">{{ $t('batchClear') }}</a-select-option>
          </a-select>
        </label>
        <a-auto-complete v-if="batch.action === 'set'" :value="batch.category"
          :options="categories.map(value => ({ value }))" :placeholder="$t('categoryHint')"
          @update:value="batch.category = $event || ''" />
        <label>{{ $t('tag') }}
          <a-select v-model:value="batch.mode" @change="batch.tags = []">
            <a-select-option value="keep">{{ $t('batchKeep') }}</a-select-option>
            <a-select-option value="add">{{ $t('batchAdd') }}</a-select-option>
            <a-select-option value="remove">{{ $t('batchRemove') }}</a-select-option>
            <a-select-option value="replace">{{ $t('batchReplace') }}</a-select-option>
            <a-select-option value="clear">{{ $t('batchClear') }}</a-select-option>
          </a-select>
        </label>
        <a-select v-if="needsTags" v-model:value="batch.tags" :mode="batch.mode === 'remove' ? 'multiple' : 'tags'"
          :placeholder="$t('tag')" allow-clear>
          <a-select-option v-for="tag in site.tags" :key="tag.name" :value="tag.name">{{ tag.name }}</a-select-option>
        </a-select>
      </div>
    </a-modal>

    <fade-transition :duration="100">
      <article-update
        v-if="articleUpdateVisible"
        :visible="articleUpdateVisible"
        :articleFileName="currentArticleFileName"
        @close="close"
        @fetchData="$bus.$emit('site-reload', true)"
      ></article-update>
    </fade-transition>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'

import FadeTransition from '@/components/FadeTransition.vue'

import { IPost } from '../../interfaces/post'
import { categoriesOf, categoryName } from '@/helpers/article-options'
import { indexArticles, searchArticles } from '@/helpers/article-search'

import ArticleTags from './ArticleTags.vue'
import ArticleUpdate from './ArticleUpdate.vue'

import ga from '../../helpers/analytics'
function emptyBatch() {
  return { action: 'keep', category: '', mode: 'keep', tags: [] as string[] }
}

function emptyFilters() {
  return { category: undefined as string | undefined, tag: undefined as string | undefined,
    status: undefined as string | undefined, hidden: false, top: false }
}

export default defineComponent({
  name: 'Articles',
  components: {
    ArticleTags,
    ArticleUpdate,
    FadeTransition,
  },
  data() {
    const articleUpdateVisible = false
    const currentArticleFileName = ''
    const selectedPost: IPost[] = []
    const keyword = ''
    const searchInputVisible = false
    const currentPage = 1
    const pageSize = 20
    return {
      batch: emptyBatch(), batchOpen: false, savingBatch: false,
      filters: emptyFilters(),
      articleUpdateVisible,
      currentArticleFileName,
      selectedPost,
      keyword,
      searchInputVisible,
      currentPage,
      pageSize,
    }
  },
  computed: {
    needsTags(): boolean {
      return ['add', 'remove', 'replace'].includes(this.batch.mode)
    },
    categoryIcons(): Map<string, string> {
      return new Map((this.site.categoryEntries || []).map((entry: {name: string; icon?: string}) => [entry.name, entry.icon || '']))
    },
    categoryCounts(): Map<string, number> {
      const counts = new Map<string, number>()
      for (const post of this.site.posts) {
        const name = categoryName(post.data.category)
        counts.set(name, (counts.get(name) || 0) + 1)
      }
      return counts
    },
    batchReady(): boolean {
      const { action, category, mode, tags } = this.batch
      return !!this.selectedPost.length && (action !== 'keep' || mode !== 'keep')
        && (action !== 'set' || !!category.trim())
        && (!this.needsTags || (!!tags.length && tags.every(tag => !!tag.trim())))
    },
    site(): any {
      return this.$site
    },
    articleIndex(): ReturnType<typeof indexArticles> {
      return indexArticles(this.site.posts)
    },
    categories(): string[] {
      return (this.site.categoryEntries?.map((c: {name: string}) => c.name) ?? categoriesOf(this.site.posts))
    },
    filterCount(): number {
      return Object.values(this.filters).filter(value => value !== undefined && value !== false).length
    },
    postList(): IPost[] {
      const list: IPost[] = this.keyword.trim() ? searchArticles(this.articleIndex, this.keyword) : this.site.posts
      if (!this.filterCount) return list
      const { category, tag, status, hidden, top } = this.filters
      return list.filter(({ data }) =>
        (category === undefined || categoryName(data.category) === category) &&
        (tag === undefined || (tag === '' ? !data.tags?.length : data.tags?.includes(tag))) &&
        (!status || data.published === (status === 'published')) &&
        (!hidden || data.hideInList) && (!top || data.isTop))
    },
    currentPostList(): IPost[] {
      return this.postList.slice(
        (this.currentPage - 1) * this.pageSize,
        this.currentPage * this.pageSize,
      )
    },
  },
  methods: {
    emptyBatch,
    async saveBatch() {
      if (!this.batchReady || this.savingBatch) return
      this.savingBatch = true
      const { action, category, mode, tags } = this.batch
      const items = this.selectedPost.map(({ fileName, revision }) => ({ fileName, revision }))
      try {
        const result = await ipcRenderer.invoke('app-batch-posts', this.site.appDir, items, {
          category: action === 'keep' ? undefined : action === 'set' ? category : '', mode, tags,
        })
        if (result === 'failed') throw new Error('Batch edit failed')
        this.batchOpen = false
        this.selectedPost = []
        if (result === 'saved') this.$message.success(String(this.$t('saveSuccess')))
        else this.$message.warning(String(this.$t('batchConflict')))
      } catch {
        this.$message.error(String(this.$t('saveError')))
      } finally {
        this.savingBatch = false
        this.$bus.$emit('site-reload', true)
      }
    },
    emptyFilters,
    categoryName,
    activateControl(event: KeyboardEvent): any {
      if (event.repeat) return
      const target = event.currentTarget
      if (target instanceof HTMLElement) target.click()
    },
    handleSearchInputBlur(): any {
      if (!this.keyword) {
        this.searchInputVisible = false
      }
    },
    onSelectChange(post: any): any {
      const foundIndex = this.selectedPost.findIndex(
        (item: any) => item === post,
      )
      if (foundIndex !== -1) {
        this.selectedPost.splice(foundIndex, 1)
      } else {
        this.selectedPost.push(post)
      }
    },
    handlePageChanged(page: number): any {
      this.currentPage = page
      this.$nextTick(() => {
        const articlePage = this.$refs.page as HTMLElement | undefined
        articlePage?.closest('.right-container')?.scrollTo({ top: 0, behavior: 'instant' })
      })
    },
    close(): any {
      this.articleUpdateVisible = false
      this.currentArticleFileName = ''
    },
    newArticle(): any {
      this.articleUpdateVisible = true
      this.currentArticleFileName = ''

      ga.event('Post', 'Post - new', { evLabel: this.site.setting.domain })
    },
    editPost(post: IPost): any {
      this.articleUpdateVisible = true
      this.currentArticleFileName = post.fileName
    },
    async deletePost(post: IPost): Promise<any> {
      this.$confirm({
        title: `${this.$t('warning')}`,
        content: `${this.$t('deleteWarning')}`,
        okText: String(this.$t('deleteAction')),
        okType: 'danger',
        cancelText: String(this.$t('cancel')),
        onOk: () => {
          ipcRenderer.send('app-post-delete', post)
          ipcRenderer.once(
            'app-post-deleted',
            (event: IpcRendererEvent, data: any) => {
              if (data) {
                this.$message.success(String(this.$t('articleDelete')))
                this.$bus.$emit('site-reload', true)
              }
            },
          )
        },
      })
    },
    async deleteSelectedPosts(): Promise<any> {
      this.$confirm({
        title: `${this.$t('batchDelete')} · ${this.selectedPost.length}`,
        content: `${this.$t('deleteWarning')}`,
        okText: String(this.$t('deleteAction')),
        okType: 'danger',
        cancelText: String(this.$t('cancel')),
        onOk: () => {
          ipcRenderer.send('app-post-list-delete', this.selectedPost)
          ipcRenderer.once(
            'app-post-list-deleted',
            (event: IpcRendererEvent, data: any) => {
              console.log(data)
              if (data) {
                this.$bus.$emit('snackbar-display', this.$t('articleDelete'))
                this.$bus.$emit('site-reload', true)

                ga.event('Post', 'Post - delete', {
                  evLabel: this.site.setting.domain,
                  evValue: this.selectedPost.length,
                })

                this.selectedPost = []
              }
            },
          )
        },
      })
    },
    onSearch(val: string): any {
      this.keyword = val
    },
    handleKeywordChange(): void {
      this.selectedPost = []
      this.handlePageChanged(1)
    },
  },
  watch: {
    'site.posts'(posts: IPost[]) {
      // Keep only unchanged selections when the remote list replaces object identities.
      const selected = new Map(this.selectedPost.map((post: IPost) => [post.fileName, post.revision]))
      const remaining = posts.filter(post => selected.has(post.fileName) && selected.get(post.fileName) === post.revision)
      if (this.batchOpen && !this.savingBatch && remaining.length !== selected.size) {
        this.batchOpen = false
        this.$message.warning(String(this.$t('batchConflict')))
      }
      this.selectedPost = remaining
      this.currentPage = Math.min(this.currentPage, Math.max(1, Math.ceil(this.postList.length / this.pageSize)))
    },
    'site.appDir'() { this.batchOpen = false; this.filters = emptyFilters() },
    filters: { deep: true, handler: 'handleKeywordChange' },
    keyword: [{ handler: 'handleKeywordChange' }],
  },
  mounted(): any {
    this.$bus.$emit('site-reload')
  },
})
</script>

<style lang="less" scoped>
@import '~@/assets/styles/var.less';

.search-input {
  -webkit-app-region: no-drag;
  // Keep legacy input styles from stacking the clear control above the text.
  :deep(.ant-input-affix-wrapper) {
    display: inline-flex;
    align-items: center;
    height: 30px;
    padding: 0;
    &:focus-within {
      border-color: var(--gridea-accent, #555) !important;
      box-shadow: 0 0 0 2px var(--gridea-border, #ddd) !important;
    }
  }
  :deep(.ant-input-affix-wrapper input.ant-input) {
    flex: 1;
    min-width: 0;
    height: 100%;
    padding: 0 10px !important;
    border: 0 !important;
    outline: none !important;
    box-shadow: none !important;
    background: transparent !important;
  }
  :deep(.ant-input-suffix) {
    position: static;
    transform: none;
    margin: 0;
    &:has(.ant-input-clear-icon-hidden) { display: none; }
    .ant-input-clear-icon { margin-right: 10px; }
  }
}
.batch-toolbar { margin-right: auto; gap: 8px; -webkit-app-region: no-drag; }
.batch-form {
  display: grid;
  gap: 12px;
  label { display: grid; gap: 6px; min-width: 0; }
  .ant-select { width: 100%; min-width: 0; }
}
.article-filters {
  display: grid;
  gap: 10px;
  width: 230px;
  label { display: grid; gap: 4px; min-width: 0; }
  .ant-select { width: 100%; }
  .ant-checkbox-wrapper { display: flex; margin: 0; }
}
.article-filter-button {
  background: transparent;
  border: 0;
  color: inherit;
  &.active { color: var(--gridea-link, #2869cf); }
  span { font-size: 12px; margin-left: 2px; }
}
.post-body, .post-summary { min-width: 0; overflow-wrap: anywhere; }
.post-meta { white-space: nowrap; }
.article-category { flex-shrink: 0; max-width: 160px; white-space: nowrap; text-overflow: ellipsis; overflow: hidden; }
.articles-page {
  position: relative;
}

.post-container {
  min-height: 84px;
  box-shadow: inset 0 0 0 1px #eaeaea;
  border-radius: 6px;
  &:hover {
    .post-title {
      color: @link-color;
    }
  }
}

// Keep the same shape and tick contrast throughout pointer and keyboard interaction.
.post-select-checkbox {
  appearance: none;
  position: relative;
  width: 15px;
  height: 15px;
  border: 1px solid var(--gridea-border, #d5d5d5);
  border-radius: 4px;
  background: var(--gridea-panel, #fff);
  cursor: pointer;

  &:hover {
    border-color: var(--gridea-muted, #8c8c96);
  }

  &:checked {
    border-color: var(--gridea-accent, #1b1b18);
    background: var(--gridea-accent, #fff);

    &::after {
      content: '';
      position: absolute;
      inset-inline-start: 4px;
      top: 1px;
      width: 5px;
      height: 8px;
      border: solid #1b1b18;
      border-width: 0 2px 2px 0;
      transform: rotate(45deg);
    }
  }

  &:focus-visible {
    outline: 2px solid var(--gridea-muted, #515457);
    outline-offset: 2px;
  }
}

.feature-img {
  flex-shrink: 0;
  height: 84px;
  width: 176px;
  object-fit: cover;
}

.pagination-container {
  display: flex;
  justify-content: center;
  position: fixed;
  bottom: 0;
  right: 0;
  left: 200px;
  background: #fff;
  border-top: 1px solid #e8e8e88a;
}
</style>

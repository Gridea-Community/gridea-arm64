<template>
  <div ref="page" class="articles-page">
    <div class="flex justify-between tool-container">
      <div class="batch-toolbar flex items-center">
        <label class="select-matches flex items-center">
          <input type="checkbox" class="post-select-checkbox mr-2"
            :checked="!!postList.length && selectedCount === postList.length"
            :indeterminate="!!selectedCount && selectedCount < postList.length"
            :disabled="!postList.length" :aria-label="$t('selectMatches')" :title="$t('selectMatches')"
            @change="selectAll(($event.target as HTMLInputElement).checked)" />
          {{ selectedCount }} / {{ postList.length }}
        </label>
        <template v-if="selectedCount">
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
          class="post-container flex mb-2 relative cursor-pointer hover:bg-gray-100 overflow-hidden"
          v-for="(post, index) in currentPostList"
          v-memo="[post, coverURLs[index], isSelected(post), categoryIcons, $i18n.locale, currentPage, index, site.appDir]"
          :key="post.fileName"
          :class="{ 'is-selected': isSelected(post) }"
          @click="editPost(post)"
        >
          <div class="p-4 flex-1 flex post-body">
            <div class="flex flex-shrink-0 items-center pr-4">
              <input
                type="checkbox"
                class="post-select-checkbox"
                :aria-label="String($t('select')) + ' ' + post.data.title"
                @click.stop="onSelectChange(index, $event)"
                :checked="isSelected(post)"
              />
            </div>
            <ArticleSummary :post="post" :category-icons="categoryIcons" />
          </div>

          <img
            alt=""
            v-if="post.data.feature"
            :key="coverURLs[index]"
            :data-cover="coverURLs[index]"
            width="176"
            height="84"
            decoding="async"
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
      <div v-memo="[currentPage, postList.length, $i18n.locale]" class="pagination-container py-2" v-if="postList.length > pageSize">
        <a-pagination
          v-model:current="currentPage"
          :pageSize="pageSize"
          :total="postList.length"
          @change="handlePageChanged"
        />
      </div>
    </div>

    <a-modal :open="batchOpen" destroy-on-close :title="$t('bulkEdit') + ' · ' + selectedCount"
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
import { defineComponent } from 'vue'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'

import FadeTransition from '@/components/FadeTransition.vue'

import { IPost } from '../../interfaces/post'
import { categoriesOf, categoryName } from '@/helpers/article-options'
import { indexArticles, searchArticles } from '@/helpers/article-search'

import { observeArticleCovers } from '@/helpers/article-covers'
import ArticleSummary from './ArticleSummary.vue'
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
    ArticleSummary,
    ArticleUpdate,
    FadeTransition,
  },
  data() {
    const articleUpdateVisible = false
    const currentArticleFileName = ''
    const keyword = ''
    const searchInputVisible = false
    const currentPage = 1
    const pageSize = 20
    return {
      stopCovers: null as (() => void) | null,
      batch: emptyBatch(), batchOpen: false, savingBatch: false,
      filters: emptyFilters(),
      articleUpdateVisible,
      currentArticleFileName,
      allSelected: false,
      selectionExceptions: new Set<string>(),
      rangeAnchor: -1,
      keyword,
      searchInputVisible,
      currentPage,
      pageSize,
    }
  },
  computed: {
    selectedCount(): number {
      return this.allSelected ? this.postList.length - this.selectionExceptions.size : this.selectionExceptions.size
    },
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
      return !!this.selectedCount && (action !== 'keep' || mode !== 'keep')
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
    coverURLs(): string[] {
      return this.currentPostList.map(({ data }) => {
        if (!data.feature) return ''
        const url = this.$localURL(data.feature)
        return url.startsWith('app-media://file/image?') ? url + '&view=article-cover' : url
      })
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
    refreshCovers() {
      this.stopCovers?.()
      const page = this.$refs.page as HTMLElement | undefined
      this.stopCovers = page?.isConnected ? observeArticleCovers(page) : null
    },
    pauseCovers() {
      this.stopCovers?.()
      this.stopCovers = null
    },
    async saveBatch() {
      if (!this.batchReady || this.savingBatch) return
      this.savingBatch = true
      const { action, category, mode, tags } = this.batch
      const items = this.selectedItems()
      try {
        const result = await ipcRenderer.invoke('app-batch-posts', this.site.appDir, items, {
          category: action === 'keep' ? undefined : action === 'set' ? category : '', mode, tags,
        })
        if (result === 'failed') throw new Error('Batch edit failed')
        this.batchOpen = false
        this.selectAll(false)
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
    // Store checked names, or just the unchecked exceptions after selecting all pages.
    selectAll(checked: boolean) {
      this.allSelected = checked
      this.selectionExceptions = new Set<string>()
      this.rangeAnchor = -1
    },
    isSelected(post: IPost): boolean {
      return this.allSelected !== this.selectionExceptions.has(post.fileName)
    },
    selectedItems() {
      return this.postList.filter(post => this.isSelected(post))
        .map(({ fileName, revision }) => ({ fileName, revision }))
    },
    onSelectChange(index: number, event: MouseEvent) {
      const end = (this.currentPage - 1) * this.pageSize + index
      const start = event.shiftKey && this.rangeAnchor >= 0 ? this.rangeAnchor : end
      const checked = (event.target as HTMLInputElement).checked
      for (let i = Math.min(start, end); i <= Math.max(start, end); i++) {
        const name = this.postList[i].fileName
        if (checked === this.allSelected) this.selectionExceptions.delete(name)
        else this.selectionExceptions.add(name)
      }
      this.rangeAnchor = end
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
        title: `${this.$t('batchDelete')} · ${this.selectedCount}`,
        content: `${this.$t('deleteWarning')}`,
        okText: String(this.$t('deleteAction')),
        okType: 'danger',
        cancelText: String(this.$t('cancel')),
        onOk: () => {
          ipcRenderer.send('app-post-list-delete', this.selectedItems())
          ipcRenderer.once(
            'app-post-list-deleted',
            (event: IpcRendererEvent, data: any) => {
              console.log(data)
              if (data) {
                this.$bus.$emit('snackbar-display', this.$t('articleDelete'))
                this.$bus.$emit('site-reload', true)

                ga.event('Post', 'Post - delete', {
                  evLabel: this.site.setting.domain,
                  evValue: this.selectedCount,
                })

                this.selectAll(false)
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
      this.selectAll(false)
      this.handlePageChanged(1)
    },
  },
  watch: {
    coverURLs: { flush: 'post', handler: 'refreshCovers' },
    filters: { deep: true, handler: 'handleKeywordChange' },
    keyword: [{ handler: 'handleKeywordChange' }],
    postList(posts: IPost[], previous: IPost[]) {
      this.rangeAnchor = -1
      if (this.allSelected || this.selectionExceptions.size) {
        // A refresh must never select new or externally modified posts.
        const selected = new Map(previous.filter(p => this.isSelected(p)).map(p => [p.fileName, p.revision]))
        const remaining = new Set<string>()
        for (const post of posts) {
          if (selected.has(post.fileName) && selected.get(post.fileName) === post.revision) remaining.add(post.fileName)
        }
        if (this.batchOpen && !this.savingBatch && remaining.size !== selected.size) {
          this.batchOpen = false
          this.$message.warning(String(this.$t('batchConflict')))
        }
        this.allSelected = false
        this.selectionExceptions = remaining
      }
      this.currentPage = Math.min(this.currentPage, Math.max(1, Math.ceil(posts.length / this.pageSize)))
    },
    'site.appDir'() { this.batchOpen = false; this.filters = emptyFilters() },

  },
  mounted(): any {
    window.addEventListener('dock-new-article', this.newArticle)
    this.refreshCovers()
    this.$bus.$emit('site-reload')
  },
  activated() { if (!this.stopCovers) this.refreshCovers() },
  deactivated() { this.pauseCovers() },
  beforeUnmount() { window.removeEventListener('dock-new-article', this.newArticle); this.pauseCovers() },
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
.select-matches { cursor: pointer; font-variant-numeric: tabular-nums; color: var(--gridea-text, #555); }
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
  .ant-select { width: 100%; min-width: 0; }
  :deep(.ant-select-clear) {
    inset-inline-end: 34px;
    background: transparent;
    color: var(--gridea-muted, #737373);
    &:hover { color: var(--gridea-text, #222); }
  }
  :deep(.ant-select-selection-item) { padding-inline-end: 42px; }
  :deep(.ant-select-selection-search) { inset-inline-end: 54px; }
  .ant-checkbox-wrapper { display: flex; margin: 0; }
}
.article-filter-button {
  background: transparent;
  border: 0;
  color: inherit;
  &.active { color: var(--gridea-link, #2869cf); }
  span { font-size: 12px; margin-left: 2px; }
}
.post-body { min-width: 0; overflow-wrap: anywhere; }
.articles-page {
  position: relative;
}

.post-container {
  min-height: 84px;
  contain: layout paint;
  &.is-selected {
    background-color: #fff9e2;
    box-shadow: inset 0 0 0 1px #dfbe52;
  }
  box-shadow: inset 0 0 0 1px #eaeaea;
  border-radius: 6px;
  &:hover {
    :deep(.post-title) {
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

  &:indeterminate::after {
    content: '';
    position: absolute;
    inset: 5px 2px;
    background: var(--gridea-accent, #1b1b18);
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
  visibility: hidden;
  &.cover-ready { visibility: visible; }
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

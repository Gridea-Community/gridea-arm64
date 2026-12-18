<template>
  <div>
    <div class="tool-container">
      <a-tooltip placement="bottom" :title="$t('newCategory')">
        <button class="op-btn" :aria-label="$t('newCategory')" @click="edit()"><i class="zwicon-plus"></i></button>
      </a-tooltip>
    </div>
    <div v-if="!entries.length" class="taxonomy-empty">
      <a-empty :description="$t('category')" />
    </div>
    <div v-else class="content-container">
      <div v-for="entry in entries" :key="entry.name" class="tag-wrapper">
        <button class="tag" :title="entry.name" @click="edit(entry)">
          <i class="text-base mr-1" :class="entry.icon || 'ri-folder-3-line'"></i>
          <span>{{ entry.name }}</span>
          <small>{{ counts.get(entry.name) || 0 }}</small>
        </button>
        <button v-if="!counts.has(entry.name)" type="button" class="delete-icon" :aria-label="$t('deleteAction') + ' ' + entry.name" @click="remove(entry)">
          <i class="zwicon-trash" aria-hidden="true"></i>
        </button>
      </div>
    </div>
    <a-drawer :open="open" :width="400" :title="$t(source ? 'manageCategory' : 'newCategory')" @close="close">
      <a-form class="category-form" layout="vertical" :model="form">
        <a-form-item :label="$t('categoryName')" :validate-status="duplicateName ? 'error' : undefined"
          :help="duplicateName ? $t('duplicateCategory') : undefined">
          <a-input class="category-name" v-model:value="form.name" :disabled="busy" />
        </a-form-item>
        <a-form-item :label="$t('categoryUrl')" :validate-status="duplicateSlug ? 'error' : undefined"
          :help="$t(duplicateSlug ? 'duplicateCategoryUrl' : urlLocked ? 'categoryUrlLocked' : 'categoryUrlHint')">
          <a-input v-model:value="form.slug" :disabled="urlLocked || busy" />
        </a-form-item>
        <a-form-item :label="$t('categoryIcon')" :validate-status="invalidIcon ? 'error' : undefined"
          :help="$t('categoryIconHint')">
          <div class="category-icon-field">
            <a-auto-complete :value="form.icon" :options="iconOptions" :disabled="busy"
              placeholder="ri-book-line" allow-clear @update:value="form.icon = $event || ''">
              <template #option="{ value }"><i :class="value" aria-hidden="true"></i> {{ value }}</template>
            </a-auto-complete>
            <i v-if="form.icon && !invalidIcon" :class="form.icon.trim()" aria-hidden="true"></i>
          </div>
        </a-form-item>
        <a-form-item :label="$t('categoryDescription')">
          <a-textarea :value="form.description" :disabled="busy" :rows="3"
            :placeholder="$t('categoryDescriptionHint')" @update:value="form.description = $event" />
        </a-form-item>
        <p v-if="source">{{ $t('categoryScope') }}</p>
      </a-form>
      <template #footer>
        <div style="text-align:right">
          <a-button :disabled="busy" @click="close">{{ $t('cancel') }}</a-button>
          <a-button type="primary" class="ml-2" :loading="busy" :disabled="!ready" @click="save">
            {{ $t('save') }}
          </a-button>
        </div>
      </template>
    </a-drawer>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'
import { ipcRenderer } from '@/helpers/renderer-bridge'
import { categoryName } from '@/helpers/article-options'
import type { Site } from '@/store/modules/site'

type Entry = Site['categoryEntries'][number]
export default defineComponent({
  name: 'Categories',
  data: () => ({
    source: '', icons: [] as string[], form: { name: '', slug: '', icon: '', description: '' }, open: false, busy: false, base: '', folder: '',
  }),
  computed: {
    site(): Site { return this.$site },
    entries(): Entry[] { return this.site.categoryEntries || [] },
    counts(): Map<string, number> {
      const map = new Map<string, number>()
      for (const post of this.site.posts) {
        const name = categoryName(post.data.category)
        map.set(name, (map.get(name) || 0) + 1)
      }
      return map
    },
    urlLocked(): boolean { return !!this.source && this.counts.has(this.source) },
    duplicateName(): boolean {
      return this.entries.some(e => e.name !== this.source && e.name === this.form.name.trim())
    },
    duplicateSlug(): boolean {
      return this.entries.some(e => e.name !== this.source && e.slug === this.form.slug.trim())
    },
    invalidIcon(): boolean { return !!this.form.icon.trim() && !this.icons.includes(this.form.icon.trim()) },
    iconOptions() {
      const query = this.form.icon.trim().toLowerCase()
      return this.icons.filter(icon => icon.includes(query)).slice(0, 60).map(value => ({ value }))
    },
    ready(): boolean {
      if (this.invalidIcon) return false
      const name = this.form.name.trim(), slug = this.form.slug.trim()
      if (!name || /[\x00-\x1f\x7f]/.test(name)) return false
      if (this.duplicateName || this.duplicateSlug) return false
      if (slug && !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(slug)) return false
      const old = this.entries.find(e => e.name === this.source)
      return !old || name !== old.name || slug !== old.slug || this.form.icon.trim() !== (old.icon || '')
        || this.form.description.trim() !== (old.description || '')
    },
  },
  mounted() {
    ipcRenderer.invoke('app-category-icons').then(icons => { this.icons = icons })
    const entry = this.entries.find(e => e.name === this.$route.query.edit)
    if (entry) this.edit(entry)
  },
  watch: {
    'site.appDir'() { this.open = false },
  },
  methods: {
    start(entry?: Entry) {
      this.folder = this.site.appDir
      this.source = entry?.name || ''
      this.form = { name: this.source, slug: entry?.slug || '', icon: entry?.icon || '', description: entry?.description || '' }
      const affected = this.site.posts.filter(p => this.source && categoryName(p.data.category) === this.source)
        .map(({ fileName, revision }) => ({ fileName, revision }))
      this.base = JSON.stringify([this.entries, affected])
    },
    edit(entry?: Entry) {
      this.start(entry)
      this.open = true
    },
    close() { if (!this.busy) this.open = false },
    remove(entry: Entry) {
      if (this.counts.has(entry.name)) return
      this.start(entry)
      this.$confirm({
        title: this.$t('deleteAction') + ' · ' + entry.name,
        content: String(this.$t('deleteWarning')), okType: 'danger',
        okText: String(this.$t('deleteAction')), cancelText: String(this.$t('cancel')),
        onOk: () => this.submit('', ''),
      })
    },
    save() {
      if (!this.ready || this.busy) return
      return this.submit(this.form.name.trim(), this.form.slug.trim())
    },
    async submit(target: string, slug: string) {
      if (this.busy || this.folder !== this.site.appDir) return
      this.busy = true
      try {
        const result = await ipcRenderer.invoke('app-category', this.folder, this.source, target, slug, this.base, this.form.icon.trim(), this.form.description.trim())
        if (result === 'failed') throw new Error('Category save failed')
        this.open = false
        if (result === 'saved') this.$message.success(String(this.$t('saveSuccess')))
        else this.$message.warning(String(this.$t('batchConflict')))
      } catch {
        this.$message.error(String(this.$t('saveError')))
      } finally {
        this.busy = false
        this.$bus.$emit('site-reload')
      }
    },
  },
})
</script>

<style lang="less" scoped>
.category-icon-field {
  display: flex;
  align-items: center;
  gap: 12px;
  .ant-select { flex: 1; min-width: 0; }
  > i { font-size: 20px; }
}
button { background: transparent; border: 0; color: inherit; cursor: pointer; }
.tag-wrapper {
  display: inline-flex;
  align-items: center;
  max-width: 100%;
  margin: 0 24px 16px 0;
  border: 1px solid #e8e8e8;
  border-radius: 20px;
  &:hover { box-shadow: 0 4px 10px #0001; }
  > button:focus { outline: none; box-shadow: none; }
  > button:focus-visible i { text-decoration: underline; text-underline-offset: 3px; }
}
.tag {
  display: flex;
  align-items: center;
  min-width: 0;
  padding: 6px 12px;
  font-size: 12px;
  &:not(:last-child) { border-right: 1px solid #e8e8e8; }
  span { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
  small { margin-left: 8px; opacity: .75; font-size: inherit; }
}
</style>

<template>
  <div class="">
    <div class="tool-container">
      <a-tooltip placement="bottom" :title="$t('newTag')">
        <div class="op-btn" tabindex="0" @click="newTag">
          <i class="zwicon-plus"></i>
        </div>
      </a-tooltip>
    </div>
    <div v-if="!site.tags.length" class="taxonomy-empty">
      <a-empty :description="$t('tag')" />
    </div>
    <div v-else class="content-container">
      <div
        v-for="(tag, index) in site.tags"
        :key="tag.name"
        class="tag-wrapper"
      >
        <div class="tag" @click="updateTag(tag, index)">
          <i class="ri-hashtag text-base mr-1"></i> {{ tag.name }}
        </div>
        <button v-if="!tag.used" type="button" class="delete-icon"
          :aria-label="$t('deleteAction') + ' ' + tag.name" @click="handleDelete(tag.name)">
          <i class="zwicon-trash" aria-hidden="true"></i>
        </button>
      </div>
    </div>
    <a-drawer
      :title="$t('tag')"
      width="400"
      :open="visible"
      @close="close"
    >
      <a-form :model="form" layout="vertical">
        <a-form-item :label="$t('tagName')">
          <a-input v-model:value="form.name" @input="handleNameChange" />
        </a-form-item>
        <a-form-item :label="$t('tagUrl')" :help="urlLocked ? $t('tagUrlLocked') : undefined">
          <a-input :disabled="urlLocked" v-model:value="form.slug" @input="handleSlugChange" />
        </a-form-item>
      </a-form>
      <template #footer>
        <div style="text-align:right">
          <a-button :style="{ marginRight: '8px' }" @click="close">
            {{ $t('cancel') }}
          </a-button>
          <a-button type="primary" :disabled="!canSubmit" @click="saveTag">{{
            $t('save')
          }}</a-button>
        </div>
      </template>
    </a-drawer>
  </div>
</template>

<script lang="ts">
import { defineComponent } from 'vue'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'


import { createSlug as slug } from '@/helpers/renderer-bridge'

import { Site } from '../../store/modules/site'

import { UrlFormats } from '../../helpers/enums'

import ga from '../../helpers/analytics'
export default defineComponent({
  name: 'Tags',
  data() {
    const visible = false
    const isUpdate = false
    const form = {
      name: '',
      slug: '',
      index: -1,
    }
    const slugChanged = false
    return { urlLocked: false, saving: false, visible, isUpdate, form, slugChanged, editBase: '' }
  },
  computed: {
    listBase(): string {
      return JSON.stringify([this.site.appDir, this.site.tags])
    },
    site(): Site {
      return this.$site
    },
    canSubmit(): any {
      return !this.saving && !!this.form.name.trim()
    },
  },
  methods: {
    handleNameChange(val: string): any {
      if (
        !this.isUpdate && !this.slugChanged &&
        this.site.themeConfig.tagUrlFormat === UrlFormats.Slug
      ) {
        this.form.slug = slug(this.form.name)
      }
    },
    handleSlugChange(val: string): any {
      this.slugChanged = !!val
    },
    close(): any {
      this.visible = false
    },
    newTag(): any {
      this.urlLocked = false
      this.slugChanged = false
      this.form.name = ''
      this.form.index = -1
      this.form.slug = ''
      this.editBase = this.listBase
      this.visible = true
      this.isUpdate = false
      if (this.site.themeConfig.tagUrlFormat === UrlFormats.ShortId) {
        this.form.slug = globalThis.crypto.randomUUID()
      }

      ga.event('Tags', 'Tags - new', { evLabel: this.site.setting.domain })
    },
    buildSlug(): any {
      if (this.form.slug === '') {
        if (this.site.themeConfig.tagUrlFormat === UrlFormats.Slug) {
          this.form.slug = slug(this.form.name)
        }
        if (this.site.themeConfig.tagUrlFormat === UrlFormats.ShortId) {
          this.form.slug = globalThis.crypto.randomUUID()
        }
      }
    },
    updateTag(tag: any, index: number): any {
      this.urlLocked = !!tag.used
      this.editBase = this.listBase
      this.visible = true
      this.isUpdate = true
      this.form.name = tag.name
      this.form.slug = tag.slug || ''
      this.form.index = index
    },
    saveTag(): any {
      if (!this.canSubmit) return
      this.form.name = this.form.name.trim()
      this.form.slug = this.form.slug.trim()
      if (!this.urlLocked) this.buildSlug()
      this.saving = true
      ipcRenderer.send('tag-save', { ...this.form }, this.editBase)
      ipcRenderer.once('tag-saved', (event: IpcRendererEvent, result: any, error?: string) => {
        this.saving = false
        if (error && error !== 'conflict') {
          const key = error === 'duplicate' ? 'tagDuplicate' : error === 'locked' ? 'tagUrlLocked' : 'saveError'
          this.$message.error(String(this.$t(key)))
          return
        }
        if (error === 'conflict') {
          this.$message.error(String(this.$t('remoteEditConflict')))
          this.$bus.$emit('site-reload')
          return
        }
        this.$bus.$emit('site-reload')
        this.$message.success(String(this.$t('tagSaved')))
        this.visible = false

        ga.event('Tags', 'Tags - save', { evLabel: this.form.name })
      })
    },
    async handleDelete(tagValue: string): Promise<any> {
      const base = this.listBase
      this.$confirm({
        title: `${this.$t('warning')}`,
        content: `${this.$t('deleteWarning')}`,
        okText: String(this.$t('deleteAction')),
        okType: 'danger',
        cancelText: String(this.$t('cancel')),
        onOk: () => {
          ipcRenderer.send('tag-delete', tagValue, base)
          ipcRenderer.once(
            'tag-deleted',
            (event: IpcRendererEvent, result: any, error?: string) => {
              if (error === 'conflict') {
                this.$message.error(String(this.$t('remoteEditConflict')))
                this.$bus.$emit('site-reload')
                return
              }
              this.$bus.$emit('site-reload')
              this.$message.success(String(this.$t('tagDeleted')))
              this.visible = false
            },
          )
        },
      })
    },
  },
})
</script>

<style lang="less" scoped>
.content-container {
  background: transparent;
}

.tag-wrapper {
  display: inline-flex;
  margin-right: 24px;
  margin-bottom: 16px;
  align-items: center;
  border: 1px solid #e8e8e8;
  border-radius: 20px;
  transition: all 0.3s;
  &:hover {
    // box-shadow: 0 4px 6px -1px rgba(0,0,0,.1),0 2px 4px -1px rgba(0,0,0,.06)!important;
    box-shadow:
      0 10px 15px -3px rgba(0, 0, 0, 0.1),
      0 4px 6px -2px rgba(0, 0, 0, 0.05);
  }
  .tag {
    font-size: 12px;
    margin-right: 0px;
    border-radius: 0;
    padding: 6px 16px 6px 12px;
    cursor: pointer;
    &:not(:last-child) {
      border-right: 1px solid #e8e8e8;
    }
  }
}
</style>

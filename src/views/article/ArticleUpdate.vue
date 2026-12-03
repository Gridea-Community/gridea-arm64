<template>
  <div
    class="article-update-page"
    :class="{ 'is-entering': entering }"
    v-if="visible"
    @mousemove="handlePageMousemove"
  >
    <a-modal
      :open="Boolean(recoveryDraft)"
      :width="760"
      :title="$t('draftRecoveryTitle')"
      :okText="$t('draftRecoveryRestore')"
      :cancelText="$t('draftRecoveryDiscard')"
      :closable="false"
      :maskClosable="false"
      :keyboard="false"
      @ok="restoreDraft"
      @cancel="discardRecoveryDraft"
    >
      <p>{{ $t('draftRecoveryHint') }}</p>
      <div v-if="recoveryChanges.length" class="draft-recovery-diff">
        <section
          v-for="(change, index) in recoveryChanges"
          :key="index"
          class="draft-recovery-change"
        >
          <h3>{{ change.label }}</h3>
          <div class="draft-recovery-columns">
            <div>
              <strong>{{ $t('saved') }}</strong>
              <pre>{{ change.before || '—' }}</pre>
            </div>
            <div>
              <strong>{{ $t('draftRecoveryUnsaved') }}</strong>
              <pre>{{ change.after || '—' }}</pre>
            </div>
          </div>
        </section>
      </div>
    </a-modal>
    <div class="page-title" ref="pageTitle">
      <div class="article-actions">
        <a-tooltip placement="bottom" :title="String($t('back'))">
          <div
            class="op-btn"
            role="button"
            :aria-label="String($t('back'))"
            tabindex="0"
            @click="close"
            @keydown.enter.prevent="activateControl($event)"
            @keydown.space.prevent="activateControl($event)"
          >
            <i class="zwicon-arrow-left"></i>
          </div>
        </a-tooltip>
        <a-tooltip placement="bottom" :title="$t('saveDraft')">
          <div
            class="op-btn"
            tabindex="0"
            :class="{ disabled: !canSubmit }"
            @click="saveDraft"
            role="button"
            :aria-label="String($t('saveDraft'))"
            @keydown.enter.prevent="activateControl($event)"
            @keydown.space.prevent="activateControl($event)"
            :aria-disabled="!canSubmit || saving || Boolean(recoveryDraft)"
          >
            <i class="zwicon-checkmark"></i>
          </div>
        </a-tooltip>
        <a-tooltip placement="bottom" :title="$t('save')">
          <div
            class="op-btn save-btn"
            tabindex="0"
            :class="{ disabled: !canSubmit }"
            @click="savePost"
            role="button"
            :aria-label="String($t('save'))"
            @keydown.enter.prevent="activateControl($event)"
            @keydown.space.prevent="activateControl($event)"
            :aria-disabled="!canSubmit || saving || Boolean(recoveryDraft)"
          >
            <i class="zwicon-checkmark"></i>
          </div>
        </a-tooltip>
      </div>
    </div>
    <div class="page-content">
      <div class="editor-wrapper">
        <a-input
          :aria-label="String($t('title'))"
          class="post-title"
          size="large"
          :placeholder="$t('title')"
          v-model:value="form.title"
          @change="handleTitleChange"
          @keydown="handleInputKeydown"
        ></a-input>
        <monaco-markdown-editor
          ref="monacoMarkdownEditor"
          v-model:value="form.content"
          @keydown="handleInputKeydown"
          :isPostPage="true"
          class="post-editor"
        ></monaco-markdown-editor>
        <div class="footer-info">
          {{ $t('writingIn') }}
          <a @click.prevent="openPage('https://gridea.dev')" class="link"
            >Gridea</a
          >
        </div>

        <div class="right-tool-container">
          <a-popover placement="left" trigger="click" :arrow="false">
            <template #content>
              <div class="post-stats">
                <div class="item">
                  <h4>{{ $t('words') }}</h4>
                  <div class="number">{{ postStats.wordsNumber }}</div>
                </div>
                <div class="item">
                  <h4>{{ $t('readingTime') }}</h4>
                  <div class="number">{{ postStats.formatTime }}</div>
                </div>
              </div>
            </template>
            <div
              class="op-btn"
              @click="handleInfoClick"
              role="button"
              :aria-label="String($t('postInfo'))"
              tabindex="0"
              @keydown.enter.prevent="activateControl($event)"
              @keydown.space.prevent="activateControl($event)"
            >
              <i class="zwicon-info-circle"></i>
            </div>
          </a-popover>
          <a-popover placement="left" trigger="click" :arrow="false">
            <template #content>
              <EmojiCard @select="handleEmojiSelect" />
            </template>
            <div
              class="op-btn"
              @click="handleEmojiClick"
              role="button"
              :aria-label="String($t('insertEmoji'))"
              tabindex="0"
              @keydown.enter.prevent="activateControl($event)"
              @keydown.space.prevent="activateControl($event)"
            >
              <i class="zwicon-smile"></i>
            </div>
          </a-popover>
          <a-tooltip placement="left" :title="$t('insertImage')">
            <div
              class="op-btn"
              @click="insertImage"
              role="button"
              :aria-label="String($t('insertImage'))"
              tabindex="0"
              @keydown.enter.prevent="activateControl($event)"
              @keydown.space.prevent="activateControl($event)"
            >
              <i class="zwicon-image"></i>
            </div>
          </a-tooltip>
          <a-tooltip placement="left" :title="$t('insertMore')">
            <div
              class="op-btn"
              @click="insertMore"
              role="button"
              :aria-label="String($t('insertMore'))"
              tabindex="0"
              @keydown.enter.prevent="activateControl($event)"
              @keydown.space.prevent="activateControl($event)"
            >
              <i class="zwicon-more-v"></i>
            </div>
          </a-tooltip>
          <a-tooltip placement="left" :title="$t('postSettings')">
            <div
              class="op-btn"
              @click="handlePostSettingClick"
              role="button"
              :aria-label="String($t('postSettings'))"
              tabindex="0"
              @keydown.enter.prevent="activateControl($event)"
              @keydown.space.prevent="activateControl($event)"
            >
              <i class="zwicon-cog"></i>
            </div>
          </a-tooltip>
          <a-tooltip placement="left" :title="`${$t('preview')} [Ctrl + P]`">
            <div
              class="op-btn"
              v-shortkey="['ctrl', 'p']"
              @shortkey="shortPreviewPost"
              @click="previewPost"
              role="button"
              :aria-label="String($t('preview'))"
              tabindex="0"
              @keydown.enter.prevent="activateControl($event)"
              @keydown.space.prevent="activateControl($event)"
            >
              <i class="zwicon-eye"></i>
            </div>
          </a-tooltip>
        </div>
        <div class="right-bottom-tool-container">
          <a-popover placement="leftBottom" trigger="click" :arrow="false">
            <template #content>
              <div class="keyboard-tip">💁‍♂️ 编辑区域右键能弹出快捷菜单哦</div>
              <div class="keyboard-container">
                <div
                  class="item"
                  v-for="(item, index) in shortcutKeys"
                  :key="index"
                >
                  <a-divider class="keyboard-group-title" orientation="left">{{
                    item.name
                  }}</a-divider>
                  <div class="list">
                    <div
                      class="list-item"
                      v-for="(listItem, listIndex) in item.list"
                      :key="listIndex"
                    >
                      <div class="list-item-title">{{ listItem.title }}</div>
                      <div>
                        <span
                          v-for="(keyCode, keyIndex) in listItem.keyboard"
                          :key="keyIndex"
                        >
                          <code>{{ keyCode }}</code>
                          <span
                            v-if="keyIndex !== listItem.keyboard.length - 1"
                          >
                            +
                          </span>
                        </span>
                      </div>
                    </div>
                  </div>
                </div>
              </div>
            </template>
            <div
              class="op-btn"
              role="button"
              :aria-label="String($t('keyboardShortcuts'))"
              tabindex="0"
              @keydown.enter.prevent="activateControl($event)"
              @keydown.space.prevent="activateControl($event)"
            >
              <i class="zwicon-keyboard"></i>
            </div>
          </a-popover>
        </div>
      </div>

      <a-drawer
        :open="previewVisible"
        @close="previewVisible = false"
        :width="800"
        :root-style="{ zIndex: 3200 }"
        rootClassName="article-preview-drawer"
        :bodyStyle="{ overflowY: 'auto' }"
        title=" "
      >
        <img
          class="preview-feature-image"
          v-if="featureType === 'DEFAULT' && form.featureImage.path"
          :src="$localURL(form.featureImage.path)"
          alt=""
        />
        <img
          class="preview-feature-image"
          v-if="featureType === 'EXTERNAL' && form.featureImagePath"
          :src="form.featureImagePath"
          alt=""
        />
        <h1 class="preview-title">{{ form.title }}</h1>
        <div class="preview-date">
          {{ formattedPostDate }}
        </div>
        <div class="preview-tags">
          <span class="tag" v-for="(tag, index) in form.tags" :key="index">
            {{ tag }}
          </span>
        </div>
        <div class="preview-container" ref="previewContainer"></div>
      </a-drawer>

      <a-drawer
        :title="$t('postSettings')"
        :open="postSettingsVisible"
        @close="postSettingsVisible = false"
        :width="400"
        :root-style="{ zIndex: 3200 }"
        rootClassName="article-settings-drawer"
        :bodyStyle="{ overflowY: 'auto', padding: '24px' }"
      >
        <a-form layout="vertical" class="post-settings-form">
          <details class="post-setting-group" open>
            <summary>URL</summary>
            <div class="post-setting-content">
              <a-input
                v-model:value="form.fileName"
                @change="handleFileNameChange"
              ></a-input>
            </div>
          </details>
          <details class="post-setting-group">
            <summary>{{ $t('tag') }}</summary>
            <div class="post-setting-content">
              <div>
                <a-select
                  mode="tags"
                  style="width: 100%"
                  v-model:value="form.tags"
                >
                  <a-select-option
                    v-for="tag in tags"
                    :key="tag"
                    :value="tag"
                    >{{ tag }}</a-select-option
                  >
                </a-select>
              </div>
            </div>
          </details>
          <details class="post-setting-group">
            <summary>{{ $t('createAt') }}</summary>
            <div class="post-setting-content">
              <a-date-picker
                showTime
                :allow-clear="false"
                :panel-render="renderDatePanel"
                popup-class-name="article-date-popup"
                format="YYYY-MM-DD HH:mm:ss"
                v-model:value="form.date"
                style="width: 100%"
              />
            </div>
          </details>

          <details class="post-setting-group">
            <summary>{{ $t('featureImage') }}</summary>
            <div class="post-setting-content">
              <a-radio-group
                style="margin-bottom: 16px"
                defaultValue="a"
                buttonStyle="solid"
                v-model:value="featureType"
                size="small"
              >
                <a-radio-button value="DEFAULT">{{
                  $t('default')
                }}</a-radio-button>
                <a-radio-button value="EXTERNAL">{{
                  $t('external')
                }}</a-radio-button>
              </a-radio-group>
              <div v-if="featureType === 'DEFAULT'" class="article-cover-upload">
                <a-upload
                  action=""
                  listType="picture-card"
                  class="feature-uploader"
                  :showUploadList="false"
                  :beforeUpload="beforeFeatureUpload"
                >
                  <div v-if="form.featureImage.path">
                    <img
                      class="feature-image"
                      :src="$localURL(`file://${form.featureImage.path}`)"
                      height="150"
                    />
                  </div>
                  <div v-else>
                    <img
                      src="@/assets/images/image_upload.svg"
                      class="upload-img"
                    />
                    <i class="zwicon-upload upload-icon"></i>
                  </div>
                </a-upload>
                <a-button
                  v-if="form.featureImage.path"
                  danger
                  block
                  @click="form.featureImage = { path: '', name: '', type: '' }"
                  ><i class="ri-delete-bin-4-line"></i
                ></a-button>
              </div>
              <div v-if="featureType === 'EXTERNAL'">
                <a-input v-model:value="form.featureImagePath"></a-input>
                <div class="tip-text">{{ $t('pathContainHttps') }}</div>
                <div
                  class="feature-image-container"
                  v-if="form.featureImagePath"
                >
                  <img
                    class="feature-image"
                    :src="form.featureImagePath"
                    height="150"
                  />
                </div>
              </div>
            </div>
          </details>
          <details class="post-setting-group">
            <summary>{{ $t('hideInList') }}</summary>
            <div class="post-setting-content">
              <a-switch v-model:checked="form.hideInList"></a-switch>
            </div>
          </details>
          <details class="post-setting-group">
            <summary>{{ $t('topArticles') }}</summary>
            <div class="post-setting-content">
              <a-switch v-model:checked="form.isTop"></a-switch>
            </div>
          </details>
        </a-form>
      </a-drawer>

      <!-- 编辑器点击图片上传用 -->
      <input
        ref="uploadInput"
        class="upload-input"
        type="file"
        accept="image/*"
        @change="fileChangeHandler"
      />

      <span class="save-tip">{{ postStatusTip }}</span>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, h, markRaw, type PropType, type VNode } from 'vue'
import { useInjectPanel, useProvidePanel } from 'ant-design-vue/es/vc-picker/PanelContext'

import shell from '@/helpers/renderer-link'

import localFilePath, { localAssetURL } from '@/helpers/local-file'

import previewHTML from '@/helpers/preview-html'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'


import moment from 'moment'
import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat'

import {
  draftTextChanges,
  DraftSnapshot,
  isDraftSnapshot,
} from '@/helpers/draft-recovery'

import * as monaco from 'monaco-editor'

import Prism from '@/helpers/prism'

import { wordCount, timeCalc } from '../../helpers/words-count'

import { markdown } from '@/helpers/renderer-bridge'

import MonacoMarkdownEditor from '../../components/MonacoMarkdownEditor/Index.vue'

import EmojiCard from '../../components/EmojiCard/Index.vue'

import { createSlug as slug } from '@/helpers/renderer-bridge'

import { IPost } from '../../interfaces/post'

import { Site } from '../../store/modules/site'

import { UrlFormats } from '../../helpers/enums'

import shortcutDefinitions from '../../helpers/shortcut-keys'

import ga from '../../helpers/analytics'
dayjs.extend(customParseFormat)

const DatePanelWithoutHoverPreview = defineComponent({
  setup(_, { slots }) {
    const panel = useInjectPanel()
    useProvidePanel({ ...panel, onDateMouseenter: undefined, onDateMouseleave: undefined })
    return () => slots.default?.()
  },
})

export default defineComponent({
  name: 'ArticleUpdate',
  components: {
    MonacoMarkdownEditor,
    EmojiCard,
  },
  props: {
    visible: { type: Boolean, default: false },
    articleFileName: { type: String, default: '' },
  },
  data() {
    const postSettingsVisible = false
    const previewVisible = false
    const previewPostHTML = ''
    const changedAfterLastSave = false
    const entering = false
    const shortcutKeys = shortcutDefinitions
    const form = {
      title: '',
      fileName: '',
      tags: [] as string[],
      date: dayjs(),
      content: '',
      published: false,
      hideInList: false,
      isTop: false,
      featureImage: {
        path: '',
        name: '',
        type: '',
      },
      featureImagePath: '',
      deleteFileName: '',
    }
    const featureType = 'DEFAULT' as 'DEFAULT' | 'EXTERNAL'
    const recoveryDraft = null as DraftSnapshot | null
    const recoveryBaseline = ''
    const recoverySite = ''
    const recoveryTimer = undefined as number | undefined
    const recoveryWarningShown = false
    const saving = false
    const postStatusTip = ''
    const originalFileName = ''
    const fileNameChanged = false
    return {
      postSettingsVisible,
      previewVisible,
      previewPostHTML,
      changedAfterLastSave,
      entering,
      shortcutKeys,
      form,
      featureType,
      recoveryDraft,
      recoveryBaseline,
      recoverySite,
      recoveryTimer,
      recoveryWarningShown,
      saving,
      postStatusTip,
      originalFileName,
      fileNameChanged,
    }
  },
  computed: {
    formattedPostDate(): string {
      return moment(this.form.date.toDate()).format(this.site.themeConfig.dateFormat)
    },
    site(): Site {
      return this.$site
    },
    draftSnapshot(): DraftSnapshot {
      return {
        title: this.form.title,
        content: this.form.content,
        fileName: this.form.fileName,
        tags: [...this.form.tags],
        date: this.form.date.format('YYYY-MM-DD HH:mm:ss'),
        published: Boolean(this.form.published),
        hideInList: Boolean(this.form.hideInList),
        isTop: Boolean(this.form.isTop),
        featureType: this.featureType,
        featureImage: { ...this.form.featureImage },
        featureImagePath: this.form.featureImagePath,
        fileNameChanged: this.fileNameChanged,
      }
    },
    recoveryChanges(): any {
      const draft = this.recoveryDraft
      if (!draft) return []
      const saved = this.draftSnapshot
      const isNew = !this.originalFileName
      const changes: Array<{ label: string; before: string; after: string }> =
        []
      const add = (label: string, before: string, after: string) => {
        if (before !== after) changes.push({ label, before, after })
      }
      const flag = (value: boolean) => (value ? '✓' : '—')
      const cover = (snapshot: DraftSnapshot) =>
        snapshot.featureType === 'EXTERNAL'
          ? snapshot.featureImagePath
          : snapshot.featureImage.path
      add(String(this.$t('title')), saved.title, draft.title)
      for (const change of draftTextChanges(saved.content, draft.content)) {
        changes.push({ label: String(this.$t('draftRecoveryBody')), ...change })
      }
      add('URL', isNew ? '' : saved.fileName, draft.fileName)
      add(String(this.$t('tag')), saved.tags.join(', '), draft.tags.join(', '))
      add(String(this.$t('createAt')), isNew ? '' : saved.date, draft.date)
      add(String(this.$t('featureImage')), cover(saved), cover(draft))
      add(
        String(this.$t('hideInList')),
        flag(saved.hideInList),
        flag(draft.hideInList),
      )
      add(String(this.$t('topArticles')), flag(saved.isTop), flag(draft.isTop))
      add(
        String(this.$t('status')),
        String(this.$t(saved.published ? 'published' : 'draft')),
        String(this.$t(draft.published ? 'published' : 'draft')),
      )
      return changes
    },
    dateLocale(): any {
      return this.$i18n.locale === 'zhHans' ? 'zh-cn' : 'en-us'
    },
    canSubmit(): any {
      return this.form.title && this.form.content
    },
    tags(): any {
      return this.site.tags.map((tag: any) => tag.name)
    },
    postStats(): any {
      const reading = timeCalc(this.form.content)
      const second = Number(
        (reading.second - (reading.minius - 1) * 60).toFixed(2),
      )
      const formatTime = `${Math.floor(reading.second / 60)}m ${second < 60 ? second : ''}${second < 60 ? 's' : ''}`

      let wordsNumber = 0
      wordCount(this.form.content, (count: number) => {
        wordsNumber = count
      })

      return {
        formatTime: formatTime,
        wordsNumber: Array.isArray(wordsNumber) ? 0 : wordsNumber,
      }
    },
  },
  methods: {
    renderDatePanel(panel: VNode): VNode {
      return h(DatePanelWithoutHoverPreview, null, () => panel)
    },
    activateControl(event: KeyboardEvent): any {
      if (event.repeat) return
      const target = event.currentTarget
      if (target instanceof HTMLElement) target.click()
    },
    scheduleRecovery(): any {
      if (this.recoveryDraft) return
      this.changedAfterLastSave =
        JSON.stringify(this.draftSnapshot) !== this.recoveryBaseline
      window.clearTimeout(this.recoveryTimer)
      this.recoveryTimer = window.setTimeout(() => this.persistRecovery(), 400)
    },
    persistRecovery(): any {
      window.clearTimeout(this.recoveryTimer)
      if (this.recoveryDraft || !this.recoverySite) return
      const snapshot = this.draftSnapshot
      const dirty = JSON.stringify(snapshot) !== this.recoveryBaseline
      const result = window.gridea.draftRecovery(
        this.recoverySite,
        this.originalFileName,
        dirty ? 'write' : 'remove',
        snapshot,
      )
      if (result === false && !this.recoveryWarningShown) {
        this.recoveryWarningShown = true
        this.$message.warning(String(this.$t('draftRecoveryWriteFailed')))
      }
    },
    restoreDraft(): any {
      const draft = this.recoveryDraft
      if (!draft) return
      const { featureType, fileNameChanged, date, ...fields } = draft
      this.form = {
        ...this.form,
        ...fields,
        date: dayjs(date, 'YYYY-MM-DD HH:mm:ss', true),
      }
      this.featureType = featureType
      this.fileNameChanged = fileNameChanged
      this.recoveryDraft = null
      this.scheduleRecovery()
    },
    discardRecoveryDraft(): any {
      if (
        window.gridea.draftRecovery(
          this.recoverySite,
          this.originalFileName,
          'remove',
        ) !== true
      ) {
        this.$message.warning(String(this.$t('draftRecoveryWriteFailed')))
        return
      }
      this.recoveryDraft = null
    },
    buildCurrentForm(): any {
      const { articleFileName } = this
      if (articleFileName) {
        this.fileNameChanged = true // 编辑文章标题时 URL 不跟随其变化
        const currentPost = this.site.posts.find(
          (item: IPost) => item.fileName === articleFileName,
        )
        this.originalFileName = articleFileName

        if (currentPost) {
          this.form.title = currentPost.data.title
          this.form.fileName = currentPost.fileName
          this.form.tags = currentPost.data.tags || []
          this.form.date = dayjs(currentPost.data.date).isValid()
            ? dayjs(currentPost.data.date)
            : dayjs()
          this.form.content = currentPost.content
          this.form.published = currentPost.data.published
          this.form.hideInList = currentPost.data.hideInList
          this.form.isTop = currentPost.data.isTop

          if (
            currentPost.data.feature &&
            currentPost.data.feature.includes('http')
          ) {
            this.form.featureImagePath = currentPost.data.feature
            this.featureType = 'EXTERNAL'
          } else {
            this.form.featureImage.path =
              (currentPost.data.feature &&
                currentPost.data.feature.substring(7)) ||
              ''
            this.form.featureImage.name = this.form.featureImage.path.replace(
              /^.*[\\/]/,
              '',
            )
          }
        }
      } else if (this.site.themeConfig.postUrlFormat === UrlFormats.ShortId) {
        this.form.fileName = globalThis.crypto.randomUUID()
      }
    },
    beforeFeatureUpload(file: any): any {
      if (!file) {
        return
      }
      const isImage = file.type.indexOf('image') !== -1
      if (!isImage) {
        return
      }
      if (file && isImage) {
        this.form.featureImage = {
          name: file.name,
          path: localFilePath(file),
          type: file.type,
        }
      }

      ga.event('Post', 'Post - set-local-feature-image', {})
      return false
    },
    close(): any {
      if (this.saving || this.recoveryDraft) return
      if (this.changedAfterLastSave) {
        this.$confirm({
          title: `${this.$t('warning')}`,
          content: `${this.$t('unsavedWarning')}`,
          okText: `${this.$t('noSaveAndBack')}`,
          okType: 'danger',
          cancelText: `${this.$t('cancel')}`,
          zIndex: 2000,
          onOk: () => {
            window.clearTimeout(this.recoveryTimer)
            window.gridea.draftRecovery(
              this.recoverySite,
              this.originalFileName,
              'remove',
            )
            this.$emit('close')
          },
        })
        return
      }
      this.$emit('close')
    },
    updatePostSavedStatus(): any {
      this.postStatusTip = `${this.$t('savedIn')} ${dayjs().format('HH:mm:ss')}`
      this.changedAfterLastSave = false
    },
    handleTitleChange(val: string): any {
      if (
        !this.fileNameChanged &&
        this.site.themeConfig.postUrlFormat === UrlFormats.Slug
      ) {
        this.form.fileName = slug(this.form.title)
      }
    },
    handleFileNameChange(val: string): any {
      this.fileNameChanged = !!val
    },
    preventDefault(event: any): any {
      if (event.target.tagName === 'A') {
        const href = event.target.getAttribute('href')
        if (href && !href.startsWith('#')) {
          // ignore anchor link.
          event.preventDefault()
          shell.openExternal(href)
        }
      }
    },
    buildFileName(): any {
      if (this.form.fileName !== '') {
        return
      }

      this.form.fileName =
        this.site.themeConfig.postUrlFormat === UrlFormats.Slug
          ? slug(this.form.title)
          : globalThis.crypto.randomUUID()
    },
    checkArticleUrlValid(): any {
      return !this.site.posts.some(
        (post) =>
          post.fileName === this.form.fileName &&
          post.fileName !== this.originalFileName,
      )
    },
    formatForm(published?: boolean): any {
      this.buildFileName()
      const valid = this.checkArticleUrlValid()
      if (!valid) {
        this.$message.error(String(this.$t('postUrlRepeatTip')))
        return
      }

      if (this.form.fileName.includes('/')) {
        this.$message.error(String(this.$t('postUrlIncludeTip')))
        return
      }

      // 文件名改变之后，删除原来文件
      if (
        this.form.fileName.toLowerCase() !== this.originalFileName.toLowerCase()
      ) {
        this.form.deleteFileName = this.originalFileName
      }

      const form = {
        ...this.form,
        date: this.form.date.format('YYYY-MM-DD HH:mm:ss'),
      }
      if (this.featureType !== 'EXTERNAL') {
        form.featureImagePath = ''
      }
      if (this.featureType !== 'DEFAULT') {
        form.featureImage = {
          path: '',
          name: '',
          type: '',
        }
      }
      form.published =
        typeof published === 'boolean' ? published : form.published

      return form
    },
    submitPost(published?: boolean, successMessage?: string): any {
      if (!this.canSubmit || this.saving || this.recoveryDraft) return
      const form = this.formatForm(published)
      if (!form) return
      this.saving = true
      const submitted = JSON.stringify(this.draftSnapshot)
      const original = this.originalFileName
      this.persistRecovery()

      ipcRenderer.once(
        'app-post-created',
        (_event: IpcRendererEvent, data: any) => {
          this.saving = false
          if (!data) {
            this.$message.error(String(this.$t('saveError')))
            return
          }
          const unchanged = JSON.stringify(this.draftSnapshot) === submitted
          window.clearTimeout(this.recoveryTimer)
          window.gridea.draftRecovery(this.recoverySite, original, 'remove')
          this.originalFileName = form.fileName
          this.form.published = form.published
          this.recoveryBaseline = JSON.stringify({
            ...JSON.parse(submitted),
            published: form.published,
          })
          this.updatePostSavedStatus()
          if (!unchanged) this.scheduleRecovery()
          if (successMessage)
            this.$message.success(`🎉  ${this.$t(successMessage)}`)
          this.$emit('fetchData')
        },
      )
      ipcRenderer.send('app-post-create', form)
    },
    saveDraft(): any {
      this.submitPost(false, 'draftSuccess')
      ga.event('Post', 'Post - click-save-draft', {})
    },
    savePost(): any {
      this.submitPost(true, 'saveSuccess')
      ga.event('Post', 'Post - click-save-post', {})
    },
    normalSavePost(): any {
      this.submitPost()
    },
    insertImage(): any {
      ;(
        this.$refs as unknown as {
          uploadInput: any
          image: any
          articlePage: HTMLElement
          monacoMarkdownEditor: any
          previewContainer: HTMLElement
          pageTitle: HTMLElement
        }
      ).uploadInput.click()
      ga.event('Post', 'Post - click-insert-image', {})
    },
    handlePostSettingClick(): any {
      this.postSettingsVisible = true

      ga.event('Post', 'Post - click-post-setting', {})
    },
    handleInfoClick(): any {
      ga.event('Post', 'Post - click-post-info', {})
    },
    handleEmojiClick(): any {
      ga.event('Post', 'Post - click-emoji-card', {})
    },
    uploadImageFiles(files: any[]): any {
      ipcRenderer.send('image-upload', files)
      ipcRenderer.once(
        'image-uploaded',
        (event: IpcRendererEvent, data: any) => {
          if (!Array.isArray(data)) {
            this.$message.error('图片导入失败，请检查原文件后重试。')
            return
          }
          for (const path of data) {
            let url = `![](${encodeURI(`file://${path.replace(/\\/g, '/')}`)})`
            url = url.replace(/\\/g, '/')
            ;(
              this.$refs as unknown as {
                uploadInput: any
                image: any
                articlePage: HTMLElement
                monacoMarkdownEditor: any
                previewContainer: HTMLElement
                pageTitle: HTMLElement
              }
            ).monacoMarkdownEditor.editor
              .getModel()
              .applyEdits([
                {
                  range: monaco.Range.fromPositions(
                    (
                      this.$refs as unknown as {
                        uploadInput: any
                        image: any
                        articlePage: HTMLElement
                        monacoMarkdownEditor: any
                        previewContainer: HTMLElement
                        pageTitle: HTMLElement
                      }
                    ).monacoMarkdownEditor.editor.getPosition(),
                  ),
                  text: url,
                },
              ])
          }
        },
      )
    },
    insertMore(): any {
      ;(
        this.$refs as unknown as {
          uploadInput: any
          image: any
          articlePage: HTMLElement
          monacoMarkdownEditor: any
          previewContainer: HTMLElement
          pageTitle: HTMLElement
        }
      ).monacoMarkdownEditor.editor
        .getModel()
        .applyEdits([
          {
            range: monaco.Range.fromPositions(
              (
                this.$refs as unknown as {
                  uploadInput: any
                  image: any
                  articlePage: HTMLElement
                  monacoMarkdownEditor: any
                  previewContainer: HTMLElement
                  pageTitle: HTMLElement
                }
              ).monacoMarkdownEditor.editor.getPosition(),
            ),
            text: '\n<!-- more -->\n',
          },
        ])

      ga.event('Post', 'Post - click-add-more', {})
    },
    handleEmojiSelect(emoji: any): any {
      ;(
        this.$refs as unknown as {
          uploadInput: any
          image: any
          articlePage: HTMLElement
          monacoMarkdownEditor: any
          previewContainer: HTMLElement
          pageTitle: HTMLElement
        }
      ).monacoMarkdownEditor.editor
        .getModel()
        .applyEdits([
          {
            range: monaco.Range.fromPositions(
              (
                this.$refs as unknown as {
                  uploadInput: any
                  image: any
                  articlePage: HTMLElement
                  monacoMarkdownEditor: any
                  previewContainer: HTMLElement
                  pageTitle: HTMLElement
                }
              ).monacoMarkdownEditor.editor.getPosition(),
            ),
            text: emoji,
          },
        ])
    },
    previewPost(): any {
      this.previewVisible = true
      setTimeout(() => {
        ;(
          this.$refs as unknown as {
            uploadInput: any
            image: any
            articlePage: HTMLElement
            monacoMarkdownEditor: any
            previewContainer: HTMLElement
            pageTitle: HTMLElement
          }
        ).previewContainer.innerHTML = previewHTML(
          markdown.render(this.form.content),
        )
        ;(
          this.$refs as unknown as {
            uploadInput: any
            image: any
            articlePage: HTMLElement
            monacoMarkdownEditor: any
            previewContainer: HTMLElement
            pageTitle: HTMLElement
          }
        ).previewContainer
          .querySelectorAll('img')
          .forEach((image) => {
            image.src = localAssetURL(image.getAttribute('src') || '')
          })
        Prism.highlightAll()
      }, 1)

      ga.event('Post', 'Post - click-preview-post', {})
    },
    shortPreviewPost(event: any): any {
      if (this.previewVisible) {
        this.previewVisible = false
        return
      }
      this.previewPost()
    },
    fileChangeHandler(e: any): any {
      const file = (e.target.files || e.dataTransfer)[0]
      if (!file) {
        return
      }
      const isImage = file.type.indexOf('image') !== -1
      if (!isImage) {
        return
      }
      if (file && isImage) {
        this.uploadImageFiles([
          {
            name: file.name,
            path: localFilePath(file),
            type: file.type,
          },
        ])
      }
    },
    handleInputKeydown(): any {
      this.entering = true
    },
    handlePageMousemove(): any {
      this.entering = false
    },
    openPage(url: string): any {
      shell.openExternal(url)
    },
  },
  beforeUnmount(): any {
    window.clearTimeout(this.recoveryTimer)
    window.removeEventListener('pagehide', this.persistRecovery)
  },
  mounted(): any {
    this.buildCurrentForm()
    ipcRenderer.removeAllListeners('click-menu-save')
    ipcRenderer.on('click-menu-save', (event: IpcRendererEvent, data: any) => {
      this.normalSavePost()
    })

    this.recoverySite = this.site.appDir
    this.recoveryBaseline = JSON.stringify(this.draftSnapshot)
    const recovered = window.gridea.draftRecovery(
      this.recoverySite,
      this.originalFileName,
      'read',
    )
    if (
      isDraftSnapshot(recovered) &&
      dayjs(recovered.date, 'YYYY-MM-DD HH:mm:ss', true).isValid()
    ) {
      this.recoveryDraft = recovered
    }
    this.$watch('draftSnapshot', () => this.scheduleRecovery(), { deep: true })
    window.addEventListener('pagehide', this.persistRecovery)
  },
})
</script>

<style lang="less" scoped>
.draft-recovery-diff {
  max-height: 50vh;
  overflow: auto;
}

.draft-recovery-change + .draft-recovery-change {
  margin-top: 16px;
}

.draft-recovery-columns {
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 16px;

  pre {
    margin: 4px 0 0;
    white-space: pre-wrap;
    overflow-wrap: anywhere;
  }
}

.upload-input {
  display: none;
}

.btn {
  margin-left: 16px;
}
.feature-image-container {
  text-align: center;
  padding: 16px;
}

.feature-image {
  max-width: 100%;
}
.article-cover-upload {
  :deep(.ant-upload-wrapper.ant-upload-picture-card-wrapper) {
    display: block;
    width: 100%;
  }

  :deep(.ant-upload-wrapper.ant-upload-picture-card-wrapper .ant-upload.ant-upload-select-picture-card) {
    width: 100%;
    height: 104px;
    margin-inline-end: 0;
  }
}

:deep(.ant-collapse) {
  background: #f7f6f3;
}
.article-update-page {
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  bottom: 0;
  z-index: 1025;
  background: #fff;
  display: flex;
  flex-direction: column;
  .page-title {
    padding: 8px 16px;
    z-index: 1026;
    background: #fff;
    transition: opacity 700ms ease;
    border-bottom: 1px solid #e8e8e88a;

    .article-actions {
      display: flex;
      justify-content: flex-end;
    }

    .op-btn {
      height: 30px;
      line-height: 30px;
      padding: 0 16px;
      font-size: 18px;
      border-radius: 20px;
      margin-left: 8px;
      outline: none;
      display: flex;
      justify-content: center;
      align-items: center;
      transition: all 0.3s;
      i {
        font-weight: bold;
      }
      &:hover {
        background: #efefef;
        color: #515457;
      }
      &:focus {
        background: #efefef;
      }
      &.save-btn:not(.disabled) {
        color: #38a169;
        &:hover {
          background: #9ae6b4;
          color: #22543d;
        }
        &:focus {
          color: #22543d;
          background: #68d391;
        }
      }
      &.disabled {
        cursor: default;
        color: #ccc;
        // background: #fafafa;
        &:hover,
        &:focus {
          background: #fff;
        }
      }
    }
  }
  .page-content {
    background: #fff;
    flex: 1;
    display: flex;
    overflow: scroll;
  }

  &.is-entering {
    .page-title,
    .right-tool-container,
    .right-bottom-tool-container {
      opacity: 0;
    }
  }
}

.tip-text {
  margin: 8px 0;
}

.post-title {
  font-weight: 400;
  background: #fff;
  padding: 8px 0;
  font-size: 24px;
  color: #000;
  border: none;
  // border-bottom: 1px solid #e8e8e8;
  display: block;
  width: 728px;
  margin: 12px auto 12px;
  &:focus {
    box-shadow: none;
  }
}

#markdown-editor {
  :deep(.editor-toolbar) {
    position: fixed;
    top: 0px;
    z-index: 3000;
    &:before {
      margin-bottom: 7px;
    }
  }
}
.editor-container {
  padding: 32px 89px 16px 24px;
  border: 1px solid #e8e8e8;
  background: #ffffff;
  box-shadow: 0 2px 8px rgba(115, 115, 115, 0.08);
}
.ant-drawer {
  z-index: 1025;
}

.upload-img {
  width: 80px;
  margin: 0 auto;
}
.upload-icon {
  font-size: 18px;
  margin-top: 8px;
  display: block;
}

.post-settings {
  :deep(.ant-collapse-item) {
    border-bottom: 1px solid #e8e8e88a;
    > .ant-collapse-header {
      padding-left: 16px;
      background: #fbfbfb;
      .arrow {
        left: auto;
        right: 16px;
      }
    }
    &.ant-collapse-item-active {
      > .ant-collapse-header {
        background: #fff;
      }
    }
  }
}
.footer-info {
  text-align: center;
  color: #666;
  font-size: 12px;
  font-weight: lighter;
  -webkit-font-smoothing: antialiased;
  padding-top: 6px;
  margin-top: 8px;
  border-top: 1px solid #e8e8e88a;
  .link {
    color: #666;
    &:hover {
      color: #101010;
    }
  }
}

.editor-wrapper {
  width: 100%;
  margin: 0 auto;
  position: relative;
  display: flex;
  flex-direction: column;

  .post-editor {
    flex: 1;

    :deep(.monaco-markdown-editor) {
      width: 728px;
    }

    :deep(.monaco-editor) {
      .scrollbar {
        position: fixed !important;
        top: 110px !important;
      }
    }
  }
}
.right-tool-container,
.right-bottom-tool-container {
  position: fixed;
  right: 12px;
  display: flex;
  flex-direction: column;
  color: #a0aec0;
  transition: color 0.3s ease;
  transition: opacity 700ms ease;
  &:hover {
    color: #4a5568;
  }
  .op-btn {
    font-size: 18px;
    margin-top: 8px;
    padding: 4px;
    border-radius: 4px;
    line-height: 1;
    transition: all 0.3s;
    &:hover {
      background: #efefef;
      color: #515457;
    }
  }
}

.right-tool-container {
  bottom: 50%;
  transform: translateY(50%);
}

.right-bottom-tool-container {
  bottom: 2px;
}

.post-title-container {
  margin-left: 65px;
}

.save-tip {
  padding: 4px 10px;
  line-height: 22px;
  font-size: 12px;
  color: #b7b7b7;
  position: fixed;
  left: 0;
  bottom: 0;
}

.preview-container {
  width: 100%;
  flex-shrink: 0;
  font-family:
    'Noto Serif', 'PingFang SC', 'Hiragino Sans GB', 'Droid Sans Fallback',
    'Microsoft YaHei', sans-serif;
  font-size: 15px;

  :deep(a) {
    color: rgba(0, 0, 0, 0.98);
    word-wrap: break-word;
    text-decoration: none;
    border-bottom: 1px solid rgba(0, 0, 0, 0.26);
    &:hover {
      color: #000;
      border-bottom: 1px solid #000;
    }
  }
  :deep(img) {
    display: block;
    max-width: 100%;
    border-radius: 2px;
    margin: 24px auto;
  }

  :deep(p) {
    line-height: 1.62;
    margin-bottom: 1.12em;
    font-size: 15px;
    letter-spacing: 0.05em;
    hyphens: auto;
  }

  :deep(p, :deep li) {
    line-height: 1.62;
    code {
      font-family:
        'Source Code Pro', Consolas, Menlo, Monaco, 'Courier New', monospace;
      line-height: initial;
      word-wrap: break-word;
      border-radius: 0;
      background-color: #fff5f5;
      color: #c53030;
      padding: 0.2em 0.33333333em;
      font-size: 0.875rem;
      margin-left: 0.125em;
      margin-right: 0.125em;
    }
  }

  :deep(pre) {
    background: #f7f6f3;
    padding: 16px;
    border-radius: 2px;
    code {
      color: #000;
      font-family:
        'Source Code Pro', Consolas, Menlo, Monaco, 'Courier New', monospace;
    }
  }

  :deep(blockquote) {
    color: #9a9a9a;
    position: relative;
    padding: 0.4em 0 0 2.2em;
    font-size: 0.96em;
    &:before {
      position: absolute;
      top: -4px;
      left: 0;
      content: '\201c';
      font: 700 62px/1 serif;
      color: rgba(0, 0, 0, 0.1);
    }
  }

  :deep(table) {
    border-collapse: collapse;
    margin: 1rem 0;
    width: 100%;
    tr {
      border-top: 1px solid #dfe2e5;
      &:nth-child(2n) {
        background-color: #f6f8fa;
      }
    }
    td,
    th {
      border: 1px solid #dfe2e5;
      padding: 0.6em 1em;
    }
  }

  :deep(ul, :deep ol) {
    padding-left: 35px;
    line-height: 1.62;
    margin-bottom: 16px;
  }

  :deep(ol) {
    list-style: decimal !important;
  }

  :deep(ul) {
    list-style-type: square !important;
  }

  :deep(h1, h2, h3, h4, h5, h6) {
    margin: 16px 0;
    font-weight: 700;
    padding-top: 16px;
  }
  :deep(h1) {
    font-size: 1.8em;
  }
  :deep(h2) {
    font-size: 1.42em;
  }
  :deep(h3) {
    font-size: 1.17em;
  }
  :deep(h4) {
    font-size: 1em;
  }
  :deep(h5) {
    font-size: 1em;
  }
  :deep(h6) {
    font-size: 1em;
    font-weight: 500;
  }
  :deep(hr) {
    display: block;
    border: 0;
    margin: 2.24em auto 2.86em;
    &:before {
      color: rgba(0, 0, 0, 0.2);
      font-size: 1.1em;
      display: block;
      content: '* * *';
      text-align: center;
    }
  }

  :deep(.footnotes) {
    margin-left: auto;
    margin-right: auto;
    max-width: 760px;
    padding-left: 18px;
    padding-right: 18px;
    &:before {
      content: '';
      display: block;
      border-top: 4px solid rgba(0, 0, 0, 0.1);
      width: 50%;
      max-width: 100px;
      margin: 40px 0 20px;
    }
  }

  :deep(.contains-task-list) {
    list-style-type: none;
    padding-left: 30px;
  }
  :deep(.task-list-item) {
    position: relative;
  }
  :deep(.task-list-item-checkbox) {
    position: absolute;
    cursor: pointer;
    width: 16px;
    height: 16px;
    margin: 4px 0 0;
    top: -1px;
    left: -22px;
    transform-origin: center;
    transform: rotate(-90deg);
    transition: all 0.2s ease;
    &:checked {
      transform: rotate(0);
      &:before {
        border: transparent;
        background-color: #9ae6b4;
      }
      &:after {
        transform: rotate(-45deg) scale(1);
      }
      + .task-list-item-label {
        color: #999;
        text-decoration: line-through;
      }
    }
    &:before {
      content: '';
      width: 16px;
      height: 16px;
      box-sizing: border-box;
      display: inline-block;
      border: 1px solid #9ae6b4;
      border-radius: 2px;
      background-color: #fff;
      position: absolute;
      top: 0;
      left: 0;
      transition: all 0.2s ease;
    }
    &:after {
      content: '';
      transform: rotate(-45deg) scale(0);
      width: 9px;
      height: 5px;
      border: 1px solid #22543d;
      border-top: none;
      border-right: none;
      position: absolute;
      display: inline-block;
      top: 4px;
      left: 4px;
      transition: all 0.2s ease;
    }
  }

  :deep(.markdownIt-TOC) {
    list-style: none;
    background: #f7fafc;
    padding: 1.5rem;
    border-radius: 0.5rem;
    color: #4a5568;
  }

  :deep(.markdownIt-TOC ul) {
    list-style: none;
    padding-left: 16px;
  }

  :deep(mark) {
    background: #faf089;
    color: #744210;
  }
}

.preview-title {
  font-size: 24px;
  font-weight: bold;
  font-family:
    'Noto Serif', 'PingFang SC', 'Hiragino Sans GB', 'Droid Sans Fallback',
    'Microsoft YaHei', sans-serif;
}

.preview-date {
  font-size: 13px;
  color: #718096;
  margin-bottom: 16px;
}

.preview-tags {
  font-size: 12px;
  margin-bottom: 16px;
  .tag {
    display: inline-block;
    margin: 0 8px 8px 0;
    padding: 4px 8px;
    background: #f7fafc;
    color: #4a5568;
    border-radius: 20px;
  }
}

.preview-feature-image {
  max-width: 100%;
  margin-bottom: 16px;
  border-radius: 2px;
}

.keyboard-container {
  width: 200px;
  .keyboard-group-title {
    margin: 8px 0;
    font-size: 12px;
  }
  .list {
    .list-item {
      display: flex;
      justify-content: space-between;
      font-size: 12px;
      padding: 4px;
      border-radius: 2px;
      &:not(:last-child) {
        border-bottom: 1px solid #fafafa;
      }
      &:hover {
        background: #fffff0;
        color: #b7791f;
      }

      code {
        padding: 0px 4px;
        border-radius: 2px;
        background: #edf2f7;
      }
    }
  }
}

.post-stats {
  display: flex;
  .item {
    width: 50%;
    min-width: 80px;
    h4 {
      color: #718096;
      font-size: 12px;
      font-weight: normal;
    }
    .number {
      font-size: 18px;
      font-family: 'Noto Serif';
    }
  }
}

.keyboard-tip {
  font-size: 12px;
  color: #909090;
}
</style>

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
    <div class="page-content" :class="{ 'has-split-preview': splitPreview }">
      <div class="editor-wrapper">
        <a-input
          :aria-label="String($t('title'))"
          class="post-title"
          size="large"
          :placeholder="$t('title')"
          v-model:value="form.title"
          @change="handleTitleChange"
          @keydown="handleInputKeydown"
          @contextmenu.capture="handleTitleNativeMenu"
        ></a-input>
        <code-mirror-markdown-editor
          :classic="classicMarkdown"
          ref="codeMirrorMarkdownEditor"
          v-model:value="form.content"
          @keydown="handleInputKeydown"
          :isPostPage="true"
          :fluid="splitPreview"
          class="post-editor"
        ></code-mirror-markdown-editor>
        <div class="right-tool-container">
          <a-tooltip
            placement="left"
            :arrow="false"
            :trigger="['hover', 'focus']"
            :title="postInfoVisible ? '' : $t('postInfo')"
          >
            <div class="editor-tool-trigger">
              <a-popover v-model:open="postInfoVisible" placement="left" trigger="click" :arrow="false">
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
            </div>
          </a-tooltip>
          <a-tooltip
            placement="left"
            :arrow="false"
            :trigger="['hover', 'focus']"
            :title="emojiPickerVisible ? '' : $t('insertEmoji')"
          >
            <div class="editor-tool-trigger">
              <a-popover v-model:open="emojiPickerVisible" placement="left" trigger="click" :arrow="false">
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
            </div>
          </a-tooltip>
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
          <a-tooltip placement="left" :arrow="false">
            <template #title>
              <span class="editor-preview-shortcut">{{ $t('preview') }} [Ctrl + P]</span>
            </template>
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
          <a-tooltip placement="left" :title="$t('splitPreview')">
            <button
              type="button"
              class="op-btn split-preview-toggle"
              :aria-label="String($t('splitPreview'))"
              :aria-pressed="splitPreview"
              @click="splitPreview = !splitPreview"
            >
              <i class="zwicon-half-v" aria-hidden="true"></i>
            </button>
          </a-tooltip>
        </div>
        <div class="right-bottom-tool-container">
          <a-popover v-model:open="editorSettingsVisible" placement="topRight" trigger="click" :arrow="false">
            <template #content>
              <label class="editor-settings-row">
                <span>{{ $t('syncSplitPreviewScroll') }}</span>
                <a-switch
                  :checked="syncSplitPreviewScroll"
                  :aria-label="String($t('syncSplitPreviewScroll'))"
                  @update:checked="setSyncSplitPreviewScroll"
                />
              </label>
              <label class="editor-settings-row">
                <span>{{ $t('classicMarkdown') }}</span>
                <a-switch
                  :checked="classicMarkdown"
                  :aria-label="String($t('classicMarkdown'))"
                  @update:checked="classicMarkdown = $event"
                />
              </label>
            </template>
            <button
              type="button"
              class="op-btn editor-settings-toggle"
              :aria-label="String($t('editorSettings'))"
              :title="editorSettingsVisible ? undefined : String($t('editorSettings'))"
              :aria-expanded="editorSettingsVisible"
            >
              <i class="zwicon-slider-circle-h" aria-hidden="true"></i>
            </button>
          </a-popover>
          <a-popover placement="leftBottom" :align="{ offset: [-4, -40] }" trigger="click" :arrow="false"
            transition-name="" :open="shortcutsOpen" @openChange="toggleShortcuts">
            <template #content>
              <div class="keyboard-container" @mouseleave="previewShortcut()" @keydown.esc="toggleShortcuts(false)">
                <div class="keyboard-tip">{{ $t('shortcuts.hint') }}</div>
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
                      class="list-item" role="button" tabindex="0"
                      :data-action="listItem.action"
                      @mousedown.prevent
                      @mouseenter="previewShortcut(listItem.action)"
                      @mouseleave="previewShortcut()"
                      @click="applyShortcut(listItem.action)"
                      @keydown.enter.prevent="activateControl($event)"
                      @keydown.space.prevent="activateControl($event)"
                      v-for="(listItem, listIndex) in item.list"
                      :key="listIndex"
                    >
                      <div class="list-item-title">
                        {{ listItem.title }}<template v-if="'syntax' in listItem"> ({{ listItem.syntax }})</template>
                      </div>
                      <div class="shortcut-combination">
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

      <section
        v-if="splitPreview"
        ref="splitPreviewPane"
        class="split-preview-pane"
        :class="{ 'is-linked': syncSplitPreviewScroll }"
        :aria-label="String($t('preview'))"
        tabindex="0"
      >
        <article-preview split @rendered="splitLink?.refresh()" :title="form.title" :content="form.content" />
      </section>

      <a-drawer
        :open="previewVisible"
        @close="previewVisible = false"
        :width="800"
        :root-style="{ zIndex: 3200 }"
        rootClassName="article-preview-drawer"
        :bodyStyle="{ overflowY: 'auto' }"
        title=" "
      >
        <article-preview v-if="previewVisible" v-bind="previewArticle" />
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
          <details class="post-setting-group category-setting">
            <summary>{{ $t('category') }}</summary>
            <div class="post-setting-content">
              <a-auto-complete
                :value="form.category" :options="categoryChoices" allow-clear
                :placeholder="$t('categoryHint')" :aria-label="String($t('category'))"
                style="width: 100%" @update:value="form.category = $event || ''"
              />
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
          <details class="post-setting-group date-setting">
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
          <details class="post-setting-group seo-setting">
            <summary>{{ $t('customSEO') }}</summary>
            <div class="post-setting-content seo-content">
              <a-switch v-model:checked="form.seoEnabled" :aria-label="String($t('customSEO'))" />
              <a-textarea v-if="form.seoEnabled" v-model:value="form.seoDescription"
                :aria-label="String($t('customSEO'))" :auto-size="{ minRows: 3, maxRows: 8 }" />
              <div class="seo-hint text-xs">
                <p>{{ $t('seoHint') }}</p>
                <p class="mt-2">{{ $t('seoInputHint') }}</p>
              </div>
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
          <details class="post-setting-group top-setting">
            <summary>{{ $t('topArticles') }}</summary>
            <div class="post-setting-content">
              <a-switch v-model:checked="form.isTop"></a-switch>
            </div>
          </details>
          <details class="post-setting-group hide-setting">
            <summary>{{ $t('hideInList') }}</summary>
            <div class="post-setting-content">
              <a-switch v-model:checked="form.hideInList"></a-switch>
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
    <footer class="footer-info">
      {{ $t('writingIn') }}
      <a href="https://github.com/getgridea/gridea" class="link">Gridea</a>
    </footer>
  </div>
</template>

<script lang="ts">
import { defineComponent, h, markRaw, type PropType, type VNode } from 'vue'
import { useInjectPanel, useProvidePanel } from 'ant-design-vue/es/vc-picker/PanelContext'

import { titleLayout } from '@/helpers/selection-layout'
import shell from '@/helpers/renderer-link'

import localFilePath from '@/helpers/local-file'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'


import moment from 'moment'
import dayjs from 'dayjs'
import customParseFormat from 'dayjs/plugin/customParseFormat'

import {
  draftTextChanges,
  DraftSnapshot,
  isDraftSnapshot,
} from '@/helpers/draft-recovery'

import ArticlePreview from '@/components/ArticlePreview.vue'

import { wordCount, timeCalc } from '../../helpers/words-count'

import { linkSplitScroll } from '@/helpers/split-scroll'
import CodeMirrorMarkdownEditor from '../../components/CodeMirrorMarkdownEditor/Index.vue'

import EmojiCard from '../../components/EmojiCard/Index.vue'

import { createSlug as slug } from '@/helpers/renderer-bridge'

import { articleOptions, categoriesOf } from '@/helpers/article-options'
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
    CodeMirrorMarkdownEditor,
    ArticlePreview,
    EmojiCard,
  },
  props: {
    visible: { type: Boolean, default: false },
    articleFileName: { type: String, default: '' },
  },
  data() {
    const postSettingsVisible = false
    const postInfoVisible = false
    const emojiPickerVisible = false
    const previewVisible = false
    const splitPreview = false
    const changedAfterLastSave = false
    const entering = false
    const form = {
      title: '',
      fileName: '',
      tags: [] as string[],
      ...articleOptions({}),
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
    const postRevision = null as string | null
    const fileNameChanged = false
    return {
      postSettingsVisible,
      postInfoVisible,
      emojiPickerVisible,
      previewVisible,
      splitPreview,
      editorSettingsVisible: false,
      classicMarkdown: localStorage.getItem('classicMarkdown') === 'true',
      syncSplitPreviewScroll: localStorage.getItem('syncSplitPreviewScroll') === 'true',
      splitLink: null as ReturnType<typeof linkSplitScroll> | null,
      changedAfterLastSave,
      entering,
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
      shortcutsOpen: false,
      postRevision,
      fileNameChanged,
    }
  },
  watch: {
    splitPreview: { handler: 'updateSplitLink', flush: 'post' },
    classicMarkdown(value: boolean) { localStorage.setItem('classicMarkdown', String(value)) },
    syncSplitPreviewScroll: { handler: 'updateSplitLink', flush: 'post' },
  },
  computed: {
    shortcutKeys() {
      return shortcutDefinitions(this.$i18n.locale, key => String(this.$t(key)))
    },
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
        ...articleOptions(this.form),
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
      if (draft.category !== undefined) add(String(this.$t('category')), saved.category || '', draft.category)
      if (draft.seoEnabled !== undefined) add('SEO', flag(!!saved.seoEnabled), flag(draft.seoEnabled))
      if (draft.seoDescription !== undefined) add(String(this.$t('customSEO')), saved.seoDescription || '', draft.seoDescription)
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
    categoryChoices() {
      return (this.site.categoryEntries?.map((c: {name: string}) => c.name) ?? categoriesOf(this.site.posts)).map(value => ({ value }))
    },
    tags(): any {
      return this.site.tags.map((tag: any) => tag.name)
    },
    previewArticle() {
      const image = this.featureType === 'EXTERNAL'
        ? this.form.featureImagePath
        : this.form.featureImage.path ? this.$localURL(this.form.featureImage.path) : ''
      return {
        title: this.form.title,
        date: this.formattedPostDate,
        tags: this.form.tags,
        image,
        content: this.form.content,
      }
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
    setSyncSplitPreviewScroll(checked: boolean) {
      this.syncSplitPreviewScroll = checked
      localStorage.setItem('syncSplitPreviewScroll', String(checked))
    },
    updateSplitLink() {
      this.splitLink?.dispose()
      this.splitLink = null
      if (!this.splitPreview || !this.syncSplitPreviewScroll) return
      const editor = this.$refs.codeMirrorMarkdownEditor as InstanceType<typeof CodeMirrorMarkdownEditor> | undefined
      const pane = this.$refs.splitPreviewPane as HTMLElement | undefined
      if (editor?.editor?.view && pane) this.splitLink = markRaw(linkSplitScroll(editor.editor.view, pane))
    },
    renderDatePanel(panel: VNode): VNode {
      return h(DatePanelWithoutHoverPreview, null, () => panel)
    },
    toggleShortcuts(open: boolean) {
      this.shortcutsOpen = open
      if (!open) this.previewShortcut()
    },
    previewShortcut(action?: string) {
      const component = this.$refs.codeMirrorMarkdownEditor as InstanceType<typeof CodeMirrorMarkdownEditor> | undefined
      if (action) component?.formatter?.preview(action)
      else component?.formatter?.clear()
    },
    applyShortcut(action: string) {
      this.toggleShortcuts(false)
      const component = this.$refs.codeMirrorMarkdownEditor as InstanceType<typeof CodeMirrorMarkdownEditor> | undefined
      if (action === 'save') this.normalSavePost()
      else component?.formatter?.apply(action)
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
    buildCurrentForm(articleFileName: string): any {
      if (articleFileName) {
        this.fileNameChanged = true // 编辑文章标题时 URL 不跟随其变化
        const currentPost = this.site.posts.find(
          (item: IPost) => item.fileName === articleFileName,
        )
        this.originalFileName = articleFileName

        if (currentPost) {
          this.featureType = 'DEFAULT'
          this.form.featureImage = { path: '', name: '', type: '' }
          this.form.featureImagePath = ''
          this.postRevision = currentPost.revision || null
          Object.assign(this.form, articleOptions(currentPost.data))
          this.form.title = currentPost.data.title
          this.form.fileName = currentPost.fileName
          this.form.tags = [...(currentPost.data.tags || [])]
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
        (_event: IpcRendererEvent, data: any, error?: string, revision?: string) => {
          this.saving = false
          if (!data) {
            this.$message.error(String(this.$t(error === 'conflict' ? 'remoteEditConflict' : 'saveError')))
            return
          }
          const unchanged = JSON.stringify(this.draftSnapshot) === submitted
          window.clearTimeout(this.recoveryTimer)
          window.gridea.draftRecovery(this.recoverySite, original, 'remove')
          this.originalFileName = form.fileName
          this.postRevision = revision || null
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
      ipcRenderer.send('app-post-create', form, {
        fileName: original, site: this.recoverySite, revision: this.postRevision,
      })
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
          codeMirrorMarkdownEditor: any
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
            this.$message.error(String(this.$t('imageImportFailed')))
            return
          }
          for (const path of data) {
            let url = `![](${encodeURI(`file://${path.replace(/\\/g, '/')}`)})`
            url = url.replace(/\\/g, '/')
            const editorComp = this.$refs.codeMirrorMarkdownEditor as InstanceType<typeof CodeMirrorMarkdownEditor> | undefined
            editorComp?.insertTextAtCursor?.(url)
          }
        },
      )
    },
    insertMore(): any {
      const editorComp = this.$refs.codeMirrorMarkdownEditor as InstanceType<typeof CodeMirrorMarkdownEditor> | undefined
      editorComp?.insertTextAtCursor?.('\n<!-- more -->\n')

      ga.event('Post', 'Post - click-add-more', {})
    },
    handleEmojiSelect(emoji: any): any {
      const editorComp = this.$refs.codeMirrorMarkdownEditor as InstanceType<typeof CodeMirrorMarkdownEditor> | undefined
      editorComp?.insertTextAtCursor?.(emoji)
    },
    handleTitleNativeMenu(event: MouseEvent): any {
      const target = event.target as HTMLInputElement | null
      if (!target || target.tagName !== 'INPUT' || target.disabled || target.readOnly) return
      event.preventDefault()
      event.stopPropagation()
      target.focus()
      const start = target.selectionStart ?? 0
      const end = target.selectionEnd ?? 0
      const direction = target.selectionDirection || 'none'
      if (start !== end) {
        // Re-commit the selection with a real change inside the user gesture so
        // Chromium pushes the selected text to AppKit before the first native
        // menu of the process is built (otherwise Writing Tools is omitted).
        target.setSelectionRange(end, end)
        target.setSelectionRange(start, end, direction)
      }
      const original = target.value
      const text = original.slice(start, end).trim()
      const offset = original.indexOf(text, start)
      const selection = text && text.length <= 8000 ? { text, ...titleLayout(target, offset, offset + text.length) } : null
      requestAnimationFrame(() => requestAnimationFrame(async () => {
        if (!target.isConnected) return
        const result = await window.gridea.invoke('app-native-edit-menu', selection)
        if (!selection || typeof result !== 'string' || !result.trim() || result === text || /[\r\n]/.test(result)
          || !target.isConnected || target.disabled || target.readOnly || target.value !== original
          || target.selectionStart !== start || target.selectionEnd !== end) return
        target.focus()
        target.setSelectionRange(offset, offset + text.length)
        // Preserve Chromium's native undo stack and the normal input/change path.
        document.execCommand('insertText', false, result)
      }))
    },
    previewPost(): any {
      this.previewVisible = true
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
  },
  beforeUnmount(): any {
    this.splitLink?.dispose()
    window.clearTimeout(this.recoveryTimer)
    window.removeEventListener('pagehide', this.persistRecovery)
  },
  mounted(): any {
    this.buildCurrentForm(this.articleFileName)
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
    this.$watch('site.posts', (posts: IPost[]) => {
      if (!this.originalFileName || this.saving || this.recoveryDraft || this.site.appDir !== this.recoverySite) return
      const current = posts.find(post => post.fileName === this.originalFileName)
      if (!current || current.revision === this.postRevision) return
      // Keep a dirty editor on its original revision so saving still detects a conflict.
      if (JSON.stringify(this.draftSnapshot) !== this.recoveryBaseline) return
      this.buildCurrentForm(this.originalFileName)
      this.recoveryBaseline = JSON.stringify(this.draftSnapshot)
    })
    this.$watch('draftSnapshot', () => this.scheduleRecovery(), { deep: true })
    window.addEventListener('pagehide', this.persistRecovery)
  },
})
</script>

<style lang="less" scoped>
.seo-content {
  display: flex;
  flex-direction: column;
  align-items: flex-start;
  gap: 12px;
}
.seo-hint {
  color: var(--gridea-muted, #62626a);
  line-height: 1.65;
  p { margin-bottom: 0; }
}

@import '~@/assets/styles/var.less';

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
    min-height: 0;
    overflow: hidden;
  }

  .page-content.has-split-preview {
    display: grid;
    grid-template-columns: repeat(2, minmax(0, 1fr));
    min-height: 0;
    padding-inline-end: 50px;
    overflow: hidden;

    .editor-wrapper {
      min-width: 0;
      min-height: 0;
      padding: 0 24px;
    }
    .post-title { width: 100%; }
    .post-editor { min-height: 0; display: flex; flex-direction: column; }
    .post-editor :deep(.gridea-cm-host) { flex: 1; min-height: 0; }
    .post-editor :deep(.cm-editor) { min-height: 0; }
    .post-editor :deep(.cm-scroller) { min-height: 0; }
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
  width: min(728px, calc(100% - 88px));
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
  flex-shrink: 0;
  text-align: center;
  color: #666;
  font-size: 12px;
  font-weight: lighter;
  -webkit-font-smoothing: antialiased;
  padding: 6px 0 3px;
  border-top: 1px solid #e8e8e88a;
  .link {
    color: inherit;
    text-decoration: none;
    &:hover,
    &:focus-visible {
      color: var(--gridea-text, #101010);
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
    min-height: 0;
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
  .editor-tool-trigger {
    display: flex;
    flex-direction: column;
  }
  .op-btn {
    font-size: 18px;
    margin-top: 8px;
    padding: 4px;
    border-radius: 4px;
    line-height: 1;
    transition: all 0.3s;
    &:hover {
      background: var(--gridea-editor-tool-hover-bg, #efefef);
      color: var(--gridea-editor-tool-hover-text, #515457);
    }
  }
}

.right-tool-container {
  bottom: 50%;
  transform: translateY(50%);
}

.split-preview-toggle,
.editor-settings-toggle {
  border: 0;
  background: transparent;
  color: inherit;
  cursor: pointer;

  &:focus:not(:focus-visible) {
    outline: none;
  }

  &:focus-visible {
    outline: 2px solid var(--gridea-muted, #515457);
    outline-offset: 2px;
  }

  &[aria-pressed='true'],
  &[aria-expanded='true'] {
    background: var(--gridea-editor-tool-hover-bg, #efefef);
    color: var(--gridea-editor-tool-hover-text, #515457);
  }
}

.editor-preview-shortcut {
  white-space: nowrap;
}

.split-preview-pane {
  &.is-linked { overflow-anchor: none; }
  min-width: 0;
  min-height: 0;
  overflow: auto;
  border-inline-start: 1px solid var(--gridea-border, #e8e8e8);
  padding: 20px 24px;
  background: var(--gridea-bg, #fff);

  :deep(.preview-title) {
    margin: 0 0 16px;
    line-height: 1.35;
  }
}

@media (max-width: 760px) {
  .article-update-page .page-content.has-split-preview {
    grid-template-columns: minmax(0, 1fr);
    grid-template-rows: repeat(2, minmax(0, 1fr));
  }
  .split-preview-pane {
    border-inline-start: 0;
    border-block-start: 1px solid var(--gridea-border, #e8e8e8);
  }
}

.right-bottom-tool-container {
  bottom: 2px;
  flex-direction: row;
  gap: 8px;
}

.editor-settings-row + .editor-settings-row {
  margin-top: 10px;
}

.editor-settings-row {
  display: flex;
  justify-content: space-between;
  align-items: center;
  gap: 16px;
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

.keyboard-container {
  width: max-content;
  min-width: min(200px, calc(100vw - 72px));
  max-width: min(320px, calc(100vw - 72px));
  max-height: calc(100vh - 64px);
  overflow-y: auto;
  .keyboard-group-title {
    margin: 8px 0;
    font-size: 12px;
  }
  .list {
    .list-item {
      cursor: pointer;
      display: flex;
      justify-content: space-between;
      align-items: baseline;
      gap: 12px;
      font-size: 12px;
      padding: 4px;
      border-radius: 2px;
      &:not(:last-child) {
        border-bottom: 1px solid #fafafa;
      }
      &:hover {
        background: #fffff0;
        color: #85520e;
      }

      code {
        padding: 0px 4px;
        border-radius: 2px;
        background: #edf2f7;
        color: #39485b;
      }
    }
  }
}

.post-stats {
  font-family: @font-family;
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
    }
  }
}

.keyboard-tip {
  font-size: 12px;
  color: #666;
}

.shortcut-combination {
  flex-shrink: 0;
  white-space: nowrap;
}
</style>

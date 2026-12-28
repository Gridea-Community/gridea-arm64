<template>
  <div>
    <div v-if="currentThemeConfig.length > 0" style="padding-bottom: 48px">
      <a-tabs
        tabPosition="left"
        defaultActiveKey="1"
        v-model:activeKey="activeKey"
      >
        <a-tab-pane
          :tab="group"
          v-for="(group, index) in groups"
          :key="index + 1"
        >
          <div v-for="(item, index1) in currentThemeConfig" :key="index1">
            <a-form-item
              v-if="item.group === group"
              :label="item.label"
              :colon="false"
              :help="item.note"
            >
              <!-- 普通输入 -->
              <a-input
                v-if="item.type === 'input' && !item.card"
                :placeholder="item.note"
                v-model:value="form[item.name]"
              />

              <!-- 带颜色卡片输入 -->
              <a-popover :arrow="false" :title="$t('themeColor')" trigger="click" placement="bottomLeft">
                <template #content
                  ><color-card
                    @change="handleColorChange($event, item.name)"
                  ></color-card
                ></template>
                <a-input
                  :ref="`color${index1}`"
                  v-if="item.type === 'input' && item.card === 'color'"
                  :placeholder="item.note"
                  v-model:value="form[item.name]"
                >
                  <template #prefix
                    ><div
                      class="w-4 h-4 rounded-full"
                      v-if="form[item.name]"
                      :style="{ backgroundColor: form[item.name] }"
                    ></div
                  ></template>
                </a-input>
              </a-popover>

              <!-- 带文章卡片输入 -->
              <a-popover :arrow="false" :title="$t('article')" trigger="click" placement="bottomLeft">
                <template #content
                  ><posts-card
                    :posts="postsWithLink"
                    @select="handlePostSelected($event, item.name)"
                  ></posts-card
                ></template>
                <a-input
                  :ref="`color${index1}`"
                  v-if="item.type === 'input' && item.card === 'post'"
                  :placeholder="item.note"
                  v-model:value="form[item.name]"
                />
              </a-popover>
              <div
                class="tip-text mb-1"
                v-if="
                  item.type === 'input' &&
                  item.card === 'post' &&
                  form[item.name]
                "
              >
                {{ getPostTitleByLink(form[item.name]) }}
              </div>

              <!-- 下拉选择 -->
              <a-select
                v-if="item.type === 'select'"
                popup-class-name="settings-long-options"
                v-model:value="form[item.name]"
                style="width: 100%"
              >
                <a-select-option
                  v-for="(option, index2) in item.options"
                  :key="index2"
                  :value="option.value"
                  >{{ option.label }}</a-select-option
                >
              </a-select>

              <!-- 单选组合 -->
              <a-radio-group
                v-if="item.type === 'radio'"
                v-model:value="form[item.name]"
              >
                <a-radio
                  v-for="(option, index2) in item.options"
                  :key="index2"
                  :value="option.value"
                  >{{ option.label }}</a-radio
                >
              </a-radio-group>

              <!-- switch 类型 -->
              <a-switch
                v-if="item.type === 'switch'"
                v-model:checked="form[item.name]"
              />

              <!-- textarea 类型 -->
              <a-textarea
                v-if="item.type === 'textarea'"
                v-model:value="form[item.name]"
                :placeholder="item.note"
                :autoSize="{ minRows: 2, maxRows: 32 }"
              />

              <!-- picture-upload 类型 -->
              <div v-if="item.type === 'picture-upload'" style="display: flex">
                <a-upload
                  action=""
                  listType="picture-card"
                  class="feature-uploader"
                  :showUploadList="false"
                  :beforeUpload="imageUploader(item.name)"
                >
                  <div
                    v-if="
                      form[item.name] && form[item.name].startsWith('/media/')
                    "
                  >
                    <img
                      class="picture"
                      :src="
                        $localURL(
                          `file://${site.appDir}/themes/${loadedTheme}/assets${form[item.name]}`,
                        )
                      "
                      height="150"
                    />
                  </div>
                  <div v-else-if="form[item.name] === ''">
                    <img
                      src="@/assets/images/image_upload.svg"
                      class="picture"
                    />
                    <i class="zwicon-upload upload-icon"></i>
                  </div>
                  <div v-else>
                    <img
                      class="picture"
                      :src="$localURL(`file://${form[item.name]}`)"
                      alt=""
                    />
                  </div>
                </a-upload>
                <a-tooltip placement="left" :title="$t('reset')">
                  <a-button
                    style="margin-left: 8px"
                    v-if="form[item.name]"
                    shape="circle"
                    site="small"
                    @click="resetFormItem(item.name)"
                  >
                    <i class="zwicon-undo"></i>
                  </a-button>
                </a-tooltip>
              </div>

              <!-- Markdown 类型 -->
              <div v-if="item.type === 'markdown'" class="shadow p-4">
                <code-mirror-markdown-editor
                  ref="codeMirrorMarkdownEditor"
                  v-model:value="form[item.name]"
                ></code-mirror-markdown-editor>
              </div>

              <!-- array 类型 -->
              <div v-if="item.type === 'array'">
                <draggable
                  :item-key="configItemKey"
                  v-model="form[item.name]"
                  handle=".config-drag-handle"
                  :animation="150"
                  ghost-class="config-drag-ghost"
                  :force-fallback="true"
                >
                  <template
                    #item="{ element: configItem, index: configItemIndex }"
                    ><div class="item-card">
                      <button
                        type="button"
                        class="config-drag-handle"
                        :title="String($t('reorderConfigItem'))"
                        :aria-label="String($t('reorderConfigItem'))"
                        @keydown.alt.up.prevent="
                          moveConfigItem(form[item.name], configItemIndex, -1)
                        "
                        @keydown.alt.down.prevent="
                          moveConfigItem(form[item.name], configItemIndex, 1)
                        "
                      >
                        <span class="config-drag-grip" aria-hidden="true">
                          <span v-for="dot in 6" :key="dot"></span>
                        </span>
                      </button>
                      <div
                        v-for="(field, fieldIndex) in item.arrayItems"
                        :key="fieldIndex"
                      >
                        <a-form-item
                          :label="field.label"
                          :colon="false"
                          :help="field.note"
                          :labelCol="formLayout.label"
                          :wrapperCol="formLayout.wrapper"
                        >
                          <!-- 普通输入 -->
                          <a-input
                            v-if="field.type === 'input' && !field.card"
                            :placeholder="field.note"
                            v-model:value="configItem[field.name]"
                          />

                          <!-- 带颜色卡片输入 -->
                          <a-popover :arrow="false"
                            :title="$t('themeColor')"
                            trigger="click"
                            placement="bottomLeft"
                          >
                            <template #content
                              ><color-card
                                @change="
                                  handleColorChange(
                                    $event,
                                    item.name,
                                    configItemIndex,
                                    field.name,
                                  )
                                "
                              ></color-card
                            ></template>
                            <a-input
                              :ref="`color-${configItemIndex}-${fieldIndex}`"
                              v-if="
                                field.type === 'input' && field.card === 'color'
                              "
                              :placeholder="field.note"
                              v-model:value="configItem[field.name]"
                            >
                              <template #prefix
                                ><div
                                  class="w-4 h-4 rounded-full"
                                  v-if="configItem[field.name]"
                                  :style="{
                                    backgroundColor: configItem[field.name],
                                  }"
                                ></div
                              ></template>
                            </a-input>
                          </a-popover>

                          <!-- 带文章卡片输入 -->
                          <a-popover :arrow="false"
                            :title="$t('article')"
                            trigger="click"
                            placement="bottomLeft"
                          >
                            <template #content
                              ><posts-card
                                :posts="postsWithLink"
                                @select="
                                  handlePostSelected(
                                    $event,
                                    item.name,
                                    configItemIndex,
                                    field.name,
                                  )
                                "
                              ></posts-card
                            ></template>
                            <a-input
                              :ref="`color-${configItemIndex}-${fieldIndex}`"
                              v-if="
                                field.type === 'input' && field.card === 'post'
                              "
                              :placeholder="field.note"
                              v-model:value="configItem[field.name]"
                            />
                          </a-popover>
                          <div
                            class="tip-text mb-1"
                            v-if="
                              field.type === 'input' &&
                              field.card === 'post' &&
                              configItem[field.name]
                            "
                          >
                            {{ getPostTitleByLink(configItem[field.name]) }}
                          </div>

                          <!-- 下拉选择 -->
                          <a-select
                            v-if="field.type === 'select'"
                            popup-class-name="settings-long-options"
                            v-model:value="configItem[field.name]"
                            style="width: 100%"
                          >
                            <a-select-option
                              v-for="(option, index2) in field.options"
                              :key="index2"
                              :value="option.value"
                              >{{ option.label }}</a-select-option
                            >
                          </a-select>

                          <!-- 单选组合 -->
                          <a-radio-group
                            v-if="field.type === 'radio'"
                            v-model:value="configItem[field.name]"
                          >
                            <a-radio
                              v-for="(option, index2) in field.options"
                              :key="index2"
                              :value="option.value"
                              >{{ option.label }}</a-radio
                            >
                          </a-radio-group>

                          <!-- switch 类型 -->
                          <a-switch
                            v-if="field.type === 'switch'"
                            v-model:checked="configItem[field.name]"
                          />

                          <!-- textarea 类型 -->
                          <a-textarea
                            v-if="field.type === 'textarea'"
                            v-model:value="configItem[field.name]"
                            :placeholder="field.note"
                            :autoSize="{ minRows: 2, maxRows: 32 }"
                          />

                          <!-- picture-upload 类型 -->
                          <div
                            v-if="field.type === 'picture-upload'"
                            style="display: flex"
                          >
                            <a-upload
                              action=""
                              listType="picture-card"
                              class="feature-uploader"
                              :showUploadList="false"
                              :beforeUpload="
                                imageUploader(
                                  item.name,
                                  field.name,
                                  configItemIndex,
                                )
                              "
                            >
                              <div
                                v-if="
                                  configItem[field.name] &&
                                  configItem[field.name].startsWith('/media/')
                                "
                              >
                                <img
                                  class="picture"
                                  :src="
                                    $localURL(
                                      `file://${site.appDir}/themes/${loadedTheme}/assets${configItem[field.name]}`,
                                    )
                                  "
                                  height="150"
                                />
                              </div>
                              <div v-else-if="configItem[field.name] === ''">
                                <img
                                  src="@/assets/images/image_upload.svg"
                                  class="picture"
                                />
                                <i class="zwicon-upload upload-icon"></i>
                              </div>
                              <div v-else>
                                <img
                                  class="picture"
                                  :src="
                                    $localURL(
                                      `file://${configItem[field.name]}`,
                                    )
                                  "
                                  alt=""
                                />
                              </div>
                            </a-upload>
                            <a-tooltip placement="left" :title="$t('reset')">
                              <a-button
                                style="margin-left: 8px"
                                v-if="configItem[field.name]"
                                shape="circle"
                                site="small"
                                @click="
                                  resetFormItem(
                                    item.name,
                                    field.name,
                                    configItemIndex,
                                  )
                                "
                              >
                                <i class="zwicon-undo"></i>
                              </a-button>
                            </a-tooltip>
                          </div>

                          <!-- Markdown 类型 -->
                          <div
                            v-if="field.type === 'markdown'"
                            class="shadow p-4"
                          >
                            <code-mirror-markdown-editor
                              ref="codeMirrorMarkdownEditor"
                              v-model:value="configItem[field.name]"
                            ></code-mirror-markdown-editor>
                          </div>
                        </a-form-item>
                      </div>

                      <a-button
                        shape="circle"
                        @click="
                          addConfigItem(
                            form[item.name],
                            configItemIndex,
                            item.arrayItems,
                          )
                        "
                        style="margin-right: 8px"
                        ><i class="zwicon-plus"></i
                      ></a-button>
                      <a-button
                        shape="circle"
                        @click="
                          deleteConfigItem(form[item.name], configItemIndex)
                        "
                        ><i class="zwicon-minus"></i
                      ></a-button></div
                  ></template>
                </draggable>

                <a-button
                  v-if="!form[item.name] || form[item.name].length === 0"
                  block
                  @click="addConfigItem(form[item.name], 0, item.arrayItems)"
                  ><i class="zwicon-plus"></i
                ></a-button>
              </div>
            </a-form-item>
          </div>
        </a-tab-pane>
      </a-tabs>
      <footer-box>
        <div class="flex justify-between">
          <a-button @click="resetThemeCustomConfig">
            <i class="zwicon-undo"></i>
          </a-button>
          <a-button @click="saveThemeCustomConfig" type="primary">{{
            $t('save')
          }}</a-button>
        </div>
      </footer-box>
    </div>
    <div class="empty-container" v-else>
      <img class="icon" src="@/assets/images/graphic-empty-box.svg" alt="" />
      <div class="description">{{ $t('noCustomConfigTip') }}</div>
    </div>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import shell from '@/helpers/renderer-link'

import localFilePath from '@/helpers/local-file'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'

import Draggable from 'vuedraggable'

import urlJoin from 'url-join'

import { Site } from '../../../store/modules/site'

import CodeMirrorMarkdownEditor from '../../../components/CodeMirrorMarkdownEditor/Index.vue'

import FooterBox from '../../../components/FooterBox/Index.vue'

import ColorCard from '../../../components/ColorCard/Index.vue'

import PostsCard from '../../../components/PostsCard/Index.vue'
export default defineComponent({
  name: 'ThemeCustomSetting',
  components: {
    Draggable,
    CodeMirrorMarkdownEditor,
    FooterBox,
    ColorCard,
    PostsCard,
  },
  data() {
    const formLayout = {
      label: { span: 6 },
      wrapper: { span: 12 },
    }
    const form = {} as any
    const configItemKeys = new WeakMap<object, number>()
    const nextConfigItemKey = 0
    const activeKey = 1
    return { formLayout, form, configItemKeys, nextConfigItemKey, activeKey, baseRevision: '', savedForm: '', currentThemeConfig: [] as any[], loadedTheme: '' }
  },
  computed: {
    site(): Site {
      return this.$site
    },
    groups(): any[] {
      let list = this.currentThemeConfig.map((item: any) => item.group)
      list = [...new Set(list)]
      return list
    },
    postsWithLink(): any[] {
      const list = this.site.posts
        .map((post: any) => {
          return {
            ...post,
            link: urlJoin(
              this.site.setting.domain,
              this.site.themeConfig.postPath,
              post.fileName,
              '/',
            ),
          }
        })
        .filter((post: any) => post.data.published)

      return list
    },
  },
  methods: {
    configItemKey(item: object): any {
      if (!this.configItemKeys.has(item))
        this.configItemKeys.set(item, ++this.nextConfigItemKey)
      return this.configItemKeys.get(item)
    },
    moveConfigItem(items: any[], index: number, offset: number): any {
      const target = index + offset
      if (target < 0 || target >= items.length) return
      items.splice(target, 0, items.splice(index, 1)[0])
    },
    getPostTitleByLink(link: string): any {
      const foundPost = this.postsWithLink.find(
        (post: any) => post.link === link,
      )
      return (foundPost && foundPost.data.title) || ''
    },
    cloneConfigValue(value: any): any {
      return value === undefined ? undefined : JSON.parse(JSON.stringify(value))
    },
    loadCustomConfig(): any {
      if (this.loadedTheme !== this.site.themeConfig.themeName) this.activeKey = 1
      this.loadedTheme = this.site.themeConfig.themeName
      this.currentThemeConfig = this.site.currentThemeConfig || []
      this.form = {}
      this.baseRevision = this.site.themeRevision
      const keys = Object.keys(this.site.themeCustomConfig || {})
      keys.forEach((key: string) => {
        this.form[key] = this.cloneConfigValue(this.site.themeCustomConfig[key])
      })
      this.currentThemeConfig.forEach((item: any) => {
        if (this.form[item.name] === undefined) {
          this.form[item.name] = this.cloneConfigValue(item.value)
        }
      })
      this.savedForm = JSON.stringify(this.form)
    },
    openPage(url: string): any {
      shell.openExternal(url)
    },
    saveThemeCustomConfig(): any {
      const submitted = JSON.stringify(this.form)
      ipcRenderer.send('theme-custom-config-save', this.form, this.baseRevision)
      ipcRenderer.once(
        'theme-custom-config-saved',
        (event: IpcRendererEvent, result: any, error?: string, revision?: string) => {
          if (!result) {
            this.$message.error(String(this.$t(error === 'conflict' ? 'remoteEditConflict' : 'saveError')))
            return
          }
          this.savedForm = submitted
          this.baseRevision = revision || ''
          this.$bus.$emit('site-reload')
          this.$message.success(String(this.$t('saved')))
        },
      )
    },
    resetThemeCustomConfig(): any {
      this.$confirm({
        title: String(this.$t('reset')),
        content: String(this.$t('resetThemeWarning')),
        okText: String(this.$t('reset')),
        cancelText: String(this.$t('cancel')),
        onOk: () => {
          ipcRenderer.send('theme-custom-config-save', {}, this.baseRevision)
          ipcRenderer.once(
            'theme-custom-config-saved',
            async (event: IpcRendererEvent, result: any, error?: string) => {
              if (!result) {
                this.$message.error(String(this.$t(error === 'conflict' ? 'remoteEditConflict' : 'saveError')))
                return
              }
              await this.$bus.$emit('site-reload')
              this.$router.push({
                name: 'loading',
                query: { redirect: 'theme?tab=custom' },
              })
              this.$message.success(String(this.$t('reseted')))
            },
          )
        },
      })
    },
    handleColorChange(
      color: string,
      name: string,
      arrayIndex?: number,
      fieldName?: string,
    ): any {
      if (arrayIndex === undefined) {
        this.form[name] = color
      } else if (arrayIndex !== undefined && fieldName !== undefined) {
        this.form[name][arrayIndex][fieldName] = color
      }
    },
    handlePostSelected(
      postUrl: string,
      name: string,
      arrayIndex?: number,
      fieldName?: string,
    ): any {
      console.log('postUrl', postUrl)
      if (arrayIndex === undefined) {
        this.form[name] = postUrl
      } else if (arrayIndex !== undefined && fieldName !== undefined) {
        this.form[name][arrayIndex][fieldName] = postUrl
      }
    },
    imageUploader(name: string, field?: string, index?: number): any {
      return (file: File) => this.beforeImageUpload(file, name, field, index)
    },
    beforeImageUpload(
      file: any,
      formItemName: string,
      arrayFieldItemName?: string,
      configItemIndex?: number,
    ): any {
      if (!file) {
        return
      }

      if (arrayFieldItemName && typeof configItemIndex === 'number') {
        this.form[formItemName][configItemIndex][arrayFieldItemName] =
          localFilePath(file)
        return false
      }

      this.form[formItemName] = localFilePath(file)
      return false
    },
    resetFormItem(
      formItemName: string,
      arrayFieldItemName?: string,
      configItemIndex?: number,
    ): any {
      const originalItem = this.currentThemeConfig.find(
        (item: any) => item.name === formItemName,
      )
      if (arrayFieldItemName && typeof configItemIndex === 'number') {
        const foundItem = originalItem.arrayItems.find(
          (item: any) => item.name === arrayFieldItemName,
        )
        this.form[formItemName][configItemIndex][arrayFieldItemName] =
          foundItem.value
      } else {
        this.form[formItemName] = originalItem.value
      }
    },
    deleteConfigItem(formItem: any[], index: number): any {
      console.log('run...', formItem, index)
      formItem.splice(index, 1)
    },
    addConfigItem(formItem: any[], index: number, arrayItems: any): any {
      const newValue = arrayItems.reduce((o: any, c: any) => {
        o[c.name] = c.value
        return o
      }, {})
      formItem.splice(index + 1, 0, newValue)
    },
  },
  watch: {
    'site.themeRevision': {
      immediate: true,
      handler() {
        // A dirty draft must keep its original schema and conflict revision.
        if (!this.savedForm || JSON.stringify(this.form) === this.savedForm) this.loadCustomConfig()
      },
    },
  },
})
</script>

<style lang="less" scoped>
.top-container {
  display: flex;
  justify-content: space-between;
  padding-bottom: 24px;
}
.empty-container {
  text-align: center;
  padding: 40px 0;
  .icon {
    width: 48px;
  }
  .description {
    font-size: 16px;
    padding: 24px;
    color: #8c8c8c;
  }
}

.picture {
  height: 150px;
}

.config-drag-handle {
  position: absolute;
  inset-inline-start: 12px;
  top: 50%;
  transform: translateY(-50%);
  display: grid;
  place-items: center;
  width: 28px;
  height: 32px;
  padding: 0;
  border: 0;
  background: transparent;
  color: inherit;
  cursor: grab;
  touch-action: none;
  &:active {
    cursor: grabbing;
  }
  &:focus-visible {
    outline: 1px solid currentColor;
    outline-offset: 2px;
  }
}
.config-drag-grip {
  display: grid;
  grid-template-columns: repeat(2, 3px);
  gap: 3px;

  > span {
    width: 3px;
    height: 3px;
    border-radius: 50%;
    background: currentColor;
  }
}
.config-drag-ghost {
  opacity: 0.4;
}

.item-card {
  position: relative;
  margin-bottom: 24px;
  padding: 24px;
  padding-inline-start: 48px;
  box-shadow:
    0 1px 3px 0 rgba(0, 0, 0, 0.1),
    0 1px 2px 0 rgba(0, 0, 0, 0.06);
  border-radius: 6px;
}

:deep(.ant-slider-rail) {
  background: #e1e1e1;
}

:deep(.ant-card) {
  background: transparent;
}
:deep(.ant-card-head) {
  border-bottom: none;
}

:deep(.ant-tabs-nav .ant-tabs-tab-active) {
  color: #1b1b18;
  border-radius: 4px 0 0 4px;
  &::after {
    display: none;
  }
}

:deep(
  .ant-tabs .ant-tabs-left-bar .ant-tabs-ink-bar,
  .ant-tabs .ant-tabs-right-bar .ant-tabs-ink-bar
) {
  width: 1px;
}
</style>

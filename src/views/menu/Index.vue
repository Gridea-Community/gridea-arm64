<template>
  <div class="">
    <div class="tool-container">
      <a-tooltip placement="bottom" :title="$t('newMenu')">
        <div class="op-btn" tabindex="0" @click="newMenu">
          <i class="zwicon-plus"></i>
        </div>
      </a-tooltip>
    </div>
    <div class="content-container">
      <draggable
        item-key="name"
        v-model="menuList"
        handle=".handle"
        @change="handleMenuSort"
      >
        <template #item="{ element: menu, index: index }"
          ><div
            class="menu-container flex mb-2 rounded-sm relative cursor-pointer transition-fast hover:bg-gray-100"
            @click="editMenu(menu, index)"
          >
            <div class="flex items-center pl-4 handle cursor-move">
              <i class="ri-drag-move-line"></i>
            </div>
            <div class="p-4 flex-1">
              <div class="text-base text-gray-700 mb-2">
                {{ menu.name }}
              </div>
              <div class="text-xs flex items-center">
                <div
                  class="text-xs flex items-center px-2 rounded border bg-gray-100 border-gray-200 text-gray-500 mr-4"
                >
                  {{ menu.openType }}
                  <i
                    class="ri-external-link-line ml-2"
                    v-if="menu.openType === 'External'"
                  ></i>
                </div>
                <div class="text-gray-300">
                  {{ menu.link }}
                </div>
              </div>
            </div>
            <div class="flex items-center px-4">
              <i
                class="ri-delete-bin-4-line hover:text-red-700"
                @click.stop="deleteMenu(menu.name)"
              ></i>
            </div></div
        ></template>
      </draggable>
    </div>
    <a-drawer
      title="Menu"
      width="400"
      :open="visible"
      @close="close"
      :wrapStyle="{
        height: 'calc(100% - 108px)',
        overflow: 'auto',
        paddingBottom: '108px',
      }"
    >
      <a-form :model="form" layout="vertical">
        <a-form-item :label="$t('name')">
          <a-input v-model:value="form.name" />
        </a-form-item>
        <a-form-item label=" ">
          <a-radio-group
            defaultValue="a"
            buttonStyle="solid"
            v-model:value="form.openType"
          >
            <a-radio-button
              v-for="item in menuTypes"
              :key="item"
              :value="item"
              >{{ item }}</a-radio-button
            >
          </a-radio-group>
        </a-form-item>
        <a-form-item label="Link">
          <a-input
            v-model:value="form.link"
            class="link-input"
            placeholder="输入或从下面选择"
          ></a-input>
          <a-select v-model:value="form.link">
            <a-select-option
              v-for="item in menuLinks"
              :key="item.value"
              :value="item.value"
              >{{ item.text }}</a-select-option
            >
          </a-select>
        </a-form-item>
      </a-form>
      <div
        :style="{
          position: 'absolute',
          left: 0,
          bottom: 0,
          width: '100%',
          padding: '10px 16px',
          background: '#fff',
          textAlign: 'right',
        }"
      >
        <a-button :style="{ marginRight: '8px' }" @click="close">
          {{ $t('cancel') }}
        </a-button>
        <a-button type="primary" :disabled="!canSubmit" @click="saveMenu">{{
          $t('save')
        }}</a-button>
      </div>
    </a-drawer>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'

import urlJoin from 'url-join'

import Draggable from 'vuedraggable'

import { MenuTypes } from '../../helpers/enums'

import { IMenu } from '../../interfaces/menu'

import { IPost } from '../../interfaces/post'

import ga from '../../helpers/analytics'

interface IForm {
  name: any
  index: any
  openType: string
  link: string
}
export default defineComponent({
  name: 'Menu',
  components: {
    Draggable,
  },
  data() {
    const form = {
      name: '',
      index: '',
      openType: MenuTypes.Internal,
      link: '',
    } as IForm
    const menuList = [] as any
    const draggleList = [] as any
    const visible = false
    const menuTypes = MenuTypes
    return { form, menuList, draggleList, visible, menuTypes, editBase: '' }
  },
  computed: {
    listBase(): string {
      return JSON.stringify([this.site.appDir, this.site.menus])
    },
    site(): any {
      return this.$site
    },
    menuLinks(): any {
      const { setting, themeConfig } = this.site
      const posts = this.site.posts.map((item: IPost) => {
        return {
          text: `📄 ${item.data.title}`,
          value: urlJoin(setting.domain, themeConfig.postPath, item.fileName),
        }
      })
      return [
        {
          text: '🏠 Homepage',
          value: setting.domain,
        },
        {
          text: '📚 Archives',
          value: urlJoin(setting.domain, themeConfig.archivesPath),
        },
        {
          text: '🏷️ Tags',
          value: urlJoin(setting.domain, 'tags'),
        },
        ...posts,
      ]
    },
    canSubmit(): any {
      return this.form.name && this.form.link
    },
  },
  methods: {
    newMenu(): any {
      this.form.name = null
      this.form.index = null
      this.form.openType = MenuTypes.Internal
      this.form.link = ''
      this.editBase = this.listBase
      this.visible = true

      ga.event('Menu', 'Menu - new', { evLabel: this.site.setting.domain })
    },
    close(): any {
      this.visible = false
    },
    editMenu(menu: IMenu, index: number): any {
      this.editBase = this.listBase
      this.visible = true
      this.form.index = index
      this.form.name = menu.name
      this.form.openType = menu.openType
      this.form.link = menu.link
    },
    saveMenu(): any {
      ipcRenderer.send('menu-save', { ...this.form }, this.editBase)
      ipcRenderer.once('menu-saved', (event: IpcRendererEvent, result: any, error?: string) => {
        if (error === 'conflict') {
          this.$message.error(String(this.$t('remoteEditConflict')))
          this.$bus.$emit('site-reload')
          return
        }
        if (result) this.menuList = result
        this.$bus.$emit('site-reload')
        this.$message.success(String(this.$t('menuSuccess')))
        this.visible = false

        ga.event('Menu', 'Menu - save', { evLabel: this.form.name })
      })
    },
    async deleteMenu(menuValue: string): Promise<any> {
      const base = this.listBase
      this.$confirm({
        title: `${this.$t('warning')}`,
        content: `${this.$t('deleteWarning')}`,
        okText: 'Yes',
        okType: 'danger',
        cancelText: 'No',
        onOk: () => {
          ipcRenderer.send('menu-delete', menuValue, base)
          ipcRenderer.once(
            'menu-deleted',
            (event: IpcRendererEvent, result: any, error?: string) => {
              if (error === 'conflict') {
                this.$message.error(String(this.$t('remoteEditConflict')))
                this.$bus.$emit('site-reload')
                return
              }
              this.$bus.$emit('site-reload')
              this.$message.success(String(this.$t('menuDelete')))
              this.visible = false
            },
          )
        },
      })
    },
    async handleMenuSort(): Promise<any> {
      ipcRenderer.send('menu-sort', this.menuList, this.listBase)
      ipcRenderer.once(
        'menu-sorted',
        (event: IpcRendererEvent, result: any, error?: string) => {
          if (error === 'conflict') {
            this.$message.error(String(this.$t('remoteEditConflict')))
            this.$bus.$emit('site-reload')
            return
          }
          this.$bus.$emit('site-reload')
          this.$message.success(String(this.$t('menuSuccess')))
          ga.event('Menu', 'Menu - sort', { evLabel: '' })
        },
      )
    },
  },
  watch: {
    'site.menus': {
      immediate: true,
      handler(menus: IMenu[]) { this.menuList = [...menus] },
    },
  },
})
</script>

<style lang="less" scoped>
.link-input {
  margin-bottom: 8px;
}
.menu-icon {
  font-size: 18px;
}
.menu-container {
  box-shadow: inset 0 0 0 1px #eaeaea;
}
.menu-title {
  color: #373530;
  &:hover {
    color: #3687eb;
  }
}
.delete-icon {
  padding: 4px 8px;
  &:hover {
    color: #fa5252;
    cursor: pointer;
  }
}
</style>

<template>
  <div class="mb-4 py-4 border-b border-gray-200">
    <div class="text-base font-medium mb-4">{{ $t('sourceFolder') }}</div>
    <a-form>
      <a-form-item
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-input v-model:value="currentFolderPath" read-only>
          <template #addonAfter
            ><i class="zwicon-folder-open px-2" @click="handleFolderSelect"></i
          ></template>
        </a-input>
      </a-form-item>
      <a-form-item
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-button type="primary" @click="save">{{ $t('save') }}</a-button>
        <a-button class="open-site-folder" :disabled="!site.appDir" @click="openSiteFolder">
          <i class="ri-folder-open-line mr-1" aria-hidden="true"></i>{{ $t('openSiteFolder') }}
        </a-button>
      </a-form-item>
    </a-form>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'
export default defineComponent({
  name: 'System',
  data() {
    const formLayout = {
      label: { span: 5 },
      wrapper: { span: 12 },
    }
    const currentFolderPath = '-'
    return { formLayout, currentFolderPath }
  },
  computed: {
    site(): any {
      return this.$site
    },
  },
  watch: {
    'site.appDir'(folder: string) { this.currentFolderPath = folder },
  },
  methods: {
    async openSiteFolder() {
      const ok = await ipcRenderer.invoke('app-open-site-folder', this.site.appDir).catch(() => false)
      if (!ok) this.$message.error(String(this.$t('openSiteFolderFailed')))
    },
    save(): any {
      ipcRenderer.once(
        'app-source-folder-set',
        (event: IpcRendererEvent, data: any) => {
          if (data) {
            this.$message.success(String(this.$t('saved')))
            ipcRenderer.send('app-refresh')
          } else {
            this.$message.error(String(this.$t('saveError')))
          }
        },
      )
      ipcRenderer.send('app-source-folder-setting', this.currentFolderPath)
    },
    async handleFolderSelect(): Promise<any> {
      const res = await ipcRenderer.invoke('app-select-folder')
      if (res.filePaths.length > 0) {
        this.currentFolderPath = res.filePaths[0].replace(/\\/g, '/')
      }
    },
  },
  mounted(): any {
    this.currentFolderPath = this.site.appDir
  },
})
</script>

<style lang="less" scoped>
:deep(.ant-input-group-addon) {
  padding: 0;
}
.open-site-folder { margin-left: 8px; }
</style>

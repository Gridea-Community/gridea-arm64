<template>
  <div>
    <a-upload
      action=""
      listType="picture-card"
      class="feature-uploader"
      :showUploadList="false"
      :beforeUpload="beforeUpload"
    >
      <div v-if="faviconPath">
        <img
          class="favicon-image"
          :src="faviconPath"
          width="88px"
          height="88px"
        />
      </div>
      <div v-else>
        <a-icon type="plus" />
        <div class="ant-upload-text">Upload</div>
      </div>
    </a-upload>
    <div class="tip-text" v-if="file">
      {{ file.path }}
    </div>
    <footer-box>
      <div class="flex justify-end">
        <a-button type="primary" @click="submit">{{ $t('save') }}</a-button>
      </div>
    </footer-box>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import localFilePath from '@/helpers/local-file'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'

import { localAssetURL } from '@/helpers/local-file'

import FooterBox from '../../../components/FooterBox/Index.vue'
export default defineComponent({
  name: 'FaviconSetting',
  components: {
    FooterBox,
  },
  data() {
    const file = null as any
    const faviconPath = ''
    return { file, faviconPath }
  },
  computed: {
    site(): any {
      return this.$site
    },
  },
  methods: {
    beforeUpload(file: any): any {
      if (!file) {
        return
      }
      const isImage = file.type.indexOf('image') !== -1
      if (!isImage) {
        return
      }
      if (file && isImage) {
        this.file = {
          name: file.name,
          path: localFilePath(file),
          type: file.type,
        }
      }
      return false
    },
    submit(): any {
      if (!this.file) {
        return
      }
      console.log('click favicon upload', this.file)
      ipcRenderer.send('favicon-upload', this.file.path)
      ipcRenderer.once(
        'favicon-uploaded',
        (event: IpcRendererEvent, result: any) => {
          if (!result) {
            this.$message.error(String(this.$t('saveError')))
            return
          }
          this.file = null
          this.$bus.$emit('site-reload')
          this.faviconPath = localAssetURL(
            `file://${this.site.appDir}/favicon.ico?v=${Date.now()}`,
          )
          this.$message.success(String(this.$t('faviconSettingSuccess')))
        },
      )
    },
  },
  mounted(): any {
    this.faviconPath = localAssetURL(`file://${this.site.appDir}/favicon.ico`)
  },
})
</script>

<style lang="less" scoped>
.file-name {
  margin-bottom: 8px;
}
</style>

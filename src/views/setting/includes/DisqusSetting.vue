<template>
  <div>
    <a-form-item
      label=" "
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a @click.prevent="openPage('https://github.com/SukkaW/DisqusJS')"
        >DisqusJS {{ $t('commentDocs') }}</a
      >
    </a-form-item>
    <a-form-item
      label="shortname"
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a-input v-model:value="form.shortname"></a-input>
    </a-form-item>
    <a-form-item
      :label="$t('commentApiKey')"
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a-input v-model:value="form.apikey"></a-input>
    </a-form-item>
    <a-form-item
      label="API"
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a-input
        v-model:value="form.api"
        :placeholder="$t('default') + ' https://disqus.skk.moe/disqus/'"
      ></a-input>
    </a-form-item>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import shell from '@/helpers/renderer-link'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'
export default defineComponent({
  name: 'DisqusSetting',
  data() {
    const formLayout = {
      label: { span: 6 },
      wrapper: { span: 12 },
    }
    const form = {
      shortname: '',
      api: '',
      apikey: '',
    }
    return { formLayout, form }
  },
  computed: {
    site(): any {
      return this.$site
    },
  },
  methods: {
    openPage(url: string): any {
      shell.openExternal(url)
    },
  },
  mounted(): any {
    const { disqusSetting } = this.site.commentSetting

    this.form.shortname = disqusSetting.shortname
    this.form.api = disqusSetting.api
    this.form.apikey = disqusSetting.apikey
  },
})
</script>

<style lang="less" scoped></style>

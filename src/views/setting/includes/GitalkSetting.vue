<template>
  <div>
    <a-form-item
      label=" "
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a @click.prevent="openPage('https://github.com/gitalk/gitalk')"
        >Gitalk {{ $t('commentDocs') }}</a
      >
    </a-form-item>
    <a-form-item
      label="Client ID"
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a-input v-model:value="form.clientId"></a-input>
    </a-form-item>
    <a-form-item
      :label="$t('commentSecret')"
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a-input v-model:value="form.clientSecret"></a-input>
    </a-form-item>
    <a-form-item
      :label="$t('repository')"
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a-input v-model:value="form.repository"></a-input>
    </a-form-item>
    <a-form-item
      :label="$t('commentOwner')"
      :labelCol="formLayout.label"
      :wrapperCol="formLayout.wrapper"
      :colon="false"
    >
      <a-input v-model:value="form.owner"></a-input>
    </a-form-item>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import shell from '@/helpers/renderer-link'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'
export default defineComponent({
  name: 'GitalkSetting',
  data() {
    const formLayout = {
      label: { span: 6 },
      wrapper: { span: 12 },
    }
    const form = {
      clientId: '',
      clientSecret: '',
      repository: '',
      owner: '',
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
    const { gitalkSetting } = this.site.commentSetting

    this.form.clientId = gitalkSetting.clientId
    this.form.clientSecret = gitalkSetting.clientSecret
    this.form.repository = gitalkSetting.repository
    this.form.owner = gitalkSetting.owner
  },
})
</script>

<style lang="less" scoped></style>

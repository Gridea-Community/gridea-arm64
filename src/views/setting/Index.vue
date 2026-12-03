<template>
  <div class="">
    <a-tabs class="menu-tab" defaultActiveKey="1" :animated="false">
      <a-tab-pane :tab="$t('basicSetting')" key="1">
        <basic-setting></basic-setting>
      </a-tab-pane>
      <a-tab-pane :tab="$t('commentSetting')" key="2">
        <comment-setting></comment-setting>
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { ipcRenderer, IpcRendererEvent } from '@/helpers/renderer-bridge'

import BasicSetting from './includes/BasicSetting.vue'

import CommentSetting from './includes/CommentSetting.vue'
export default defineComponent({
  name: 'Setting',
  components: {
    BasicSetting,
    CommentSetting,
  },
  data() {
    return {}
  },
  computed: {},
  methods: {},
})
</script>

<style lang="less" scoped></style>

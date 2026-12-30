<template>
  <div class="">
    <a-tabs
      class="menu-tab"
      defaultActiveKey="basic"
      v-model:activeKey="currentTab"
      forceRender
      :animated="false"
    >
      <a-tab-pane :tab="$t('basicSetting')" key="basic">
        <basic-setting></basic-setting>
      </a-tab-pane>
      <a-tab-pane :tab="$t('customConfig')" key="custom">
        <custom-setting></custom-setting>
      </a-tab-pane>
      <a-tab-pane :tab="$t('faviconSetting')" key="favicon">
        <favicon-setting></favicon-setting>
      </a-tab-pane>
      <a-tab-pane :tab="$t('avatarSetting')" key="avatar">
        <avatar-setting></avatar-setting>
      </a-tab-pane>
      <a-tab-pane :tab="String($i18n.locale).startsWith('zh') ? '主题更新' : 'Theme updates'" key="updates">
        <theme-updates v-if="currentTab === 'updates'" />
      </a-tab-pane>
    </a-tabs>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import ThemeUpdates from './includes/ThemeUpdates.vue'
import BasicSetting from './includes/BasicSetting.vue'

import CustomSetting from './includes/CustomSetting.vue'

import FaviconSetting from './includes/FaviconSetting.vue'

import AvatarSetting from './includes/AvatarSetting.vue'
export default defineComponent({
  name: 'Theme',
  components: {
    BasicSetting,
    ThemeUpdates,
    CustomSetting,
    FaviconSetting,
    AvatarSetting,
  },
  data() {
    const currentTab = 'basic'
    return { currentTab }
  },
  computed: {},
  methods: {},
  mounted(): any {
    const { tab } = this.$route.query
    if (tab && typeof tab === 'string') {
      this.currentTab = tab
      console.log(this.currentTab)
    }
  },
})
</script>

<style lang="less" scoped></style>

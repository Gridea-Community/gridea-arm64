<template>
  <div class="mb-4 py-4 border-b border-gray-200">
    <div class="text-base font-medium mb-4">{{ $t('language') }}</div>
    <a-form>
      <a-form-item
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-radio-group name="currentLanguage" v-model:value="currentLanguage">
          <a-radio value="system">{{ $t('appearanceSystem') }}</a-radio>
          <a-radio value="zhHans">简体中文</a-radio>
          <a-radio value="en">English</a-radio>
          <a-radio value="zh_HK">繁體中文（香港）</a-radio>
          <a-radio value="zh_TW">繁體中文（台灣）</a-radio>
          <a-radio value="fr_FR">Français</a-radio>
          <a-radio value="ja_JP">日本語</a-radio>
          <a-radio value="ru">Русский</a-radio>
        </a-radio-group>
      </a-form-item>
      <a-form-item
        :labelCol="formLayout.label"
        :wrapperCol="formLayout.wrapper"
        :colon="false"
      >
        <a-button type="primary" @click="saveLanguage">{{
          $t('save')
        }}</a-button>
      </a-form-item>
    </a-form>
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import { isAppLanguage, systemLanguage } from '@/helpers/app-language'

import { ipcRenderer } from '@/helpers/renderer-bridge'
export default defineComponent({
  name: 'System',
  data() {
    const formLayout = {
      label: { span: 5 },
      wrapper: { span: 12 },
    }
    const currentLanguage = 'system'
    return { formLayout, currentLanguage }
  },
  computed: {},
  methods: {
    saveLanguage(): any {
      localStorage.setItem('language', this.currentLanguage)
      this.$i18n.locale =
        this.currentLanguage === 'system'
          ? systemLanguage(ipcRenderer.sendSync('app-locale') || '')
          : this.currentLanguage
    },
  },
  mounted(): any {
    const saved = localStorage.getItem('language')
    this.currentLanguage = isAppLanguage(saved) ? saved : 'system'
  },
})
</script>

<style lang="less" scoped></style>

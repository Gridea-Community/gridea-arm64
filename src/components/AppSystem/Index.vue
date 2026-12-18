<template>
  <div>
    <appearance-setting></appearance-setting>
    <language-setting></language-setting>
    <sound-setting></sound-setting>
    <source-folder-setting></source-folder-setting>
    <export-setting />
    <!-- Keep version information last. -->
    <version />
  </div>
</template>

<script lang="ts">
import { defineComponent, markRaw, type PropType } from 'vue'

import AppearanceSetting from './includes/AppearanceSetting.vue'

import LanguageSetting from './includes/LanguageSetting.vue'

import SourceFolderSetting from './includes/SourceFolderSetting.vue'

import SoundSetting from './includes/SoundSetting.vue'

import ExportSetting from './includes/ExportSetting.vue'
import Version from './includes/Version.vue'
export default defineComponent({
  name: 'System',
  components: {
    AppearanceSetting,
    LanguageSetting,
    SoundSetting,
    SourceFolderSetting,
    Version,
    ExportSetting,
  },
  data() {
    return {}
  },
  computed: {},
  methods: {},
})
</script>

<style lang="less" scoped></style>
